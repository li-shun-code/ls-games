import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  RotateCcw,
  Sparkles,
  Cpu,
  SlidersHorizontal,
  X,
  Lightbulb,
  Crown,
  Users,
  AlertTriangle,
  Settings2,
  CheckCircle2,
  Ban,
  Flame,
} from 'lucide-react';
import { LLMConfig, isLLMReady } from '../../services/llm';
import { sound } from '../../services/sound';
import { PresetVoiceKey, playPresetVoice, playPresetVoiceAsync, waitForTTSIdle } from '../../lib/tts';
import { recordGameOutcome } from '../../services/stats';
import { AvatarId, GameAvatar } from '../../components/GameAvatars';
import {
  Card,
  HandCombo,
  canBeat,
  classifyHand,
  dealDeck,
  findBeatingPlays,
  findLeadingPlays,
  sortCards,
} from './engine';
import {
  DouDizhuDifficulty,
  DouDizhuHistoryEntry,
  SeatIndex,
  computeDouDizhuPlay,
  computeProgramBid,
} from './ai';

interface DouDizhuGameProps {
  llmConfig: LLMConfig;
  onOpenLLMConfig: () => void;
  onStatsUpdated?: () => void;
}

type Phase = 'bidding' | 'playing' | 'game_over';

interface TableAction {
  type: 'play' | 'pass' | 'bid';
  combo?: HandCombo;
  bid?: number;
  reason?: string;
  byLLM?: boolean;
}

const SEAT_NAMES: Record<SeatIndex, string> = {
  0: '你',
  1: '右家 AI',
  2: '左家 AI',
};

function nextSeat(s: SeatIndex): SeatIndex {
  return ((s + 1) % 3) as SeatIndex;
}

function isRedCard(card: Card): boolean {
  return card.suit === '♥' || card.suit === '♦' || card.rank === 17;
}

interface PokerCardViewProps {
  card: Card;
  selected?: boolean;
  compact?: boolean;
  faceDown?: boolean;
  onClick?: () => void;
}

const PokerCardView: React.FC<PokerCardViewProps> = ({
  card,
  selected = false,
  compact = false,
  faceDown = false,
  onClick,
}) => {
  if (faceDown) {
    return (
      <div
        className={`${
          compact ? 'w-8 h-11 sm:w-9 sm:h-12 rounded-md' : 'w-12 h-[72px] rounded-xl'
        } border border-stone-300 bg-gradient-to-br from-amber-50 to-stone-200 shadow-sm flex items-center justify-center select-none`}
      >
        <div className="w-4/5 h-4/5 rounded border border-amber-300/70 bg-amber-100/50" />
      </div>
    );
  }

  const red = isRedCard(card);
  const isJoker = card.suit === 'J';

  if (compact) {
    return (
      <div
        className={`w-9 h-12 sm:w-10 sm:h-14 rounded-md sm:rounded-lg border bg-white shadow-sm flex flex-col items-center justify-between py-0.5 sm:py-1 px-1 select-none ${
          red ? 'border-red-200 text-red-600' : 'border-stone-300 text-stone-900'
        }`}
      >
        <div className="w-full flex items-center justify-between text-[11px] sm:text-[10px] font-bold leading-none">
          <span>{isJoker ? (card.rank === 17 ? '大' : '小') : card.label}</span>
          <span>{isJoker ? '★' : card.suit}</span>
        </div>
        <div className="text-sm leading-none font-bold">
          {isJoker ? '王' : card.suit}
        </div>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={onClick}
      className={`relative w-[50px] h-[74px] sm:w-[58px] sm:h-[86px] rounded-lg sm:rounded-xl border bg-white shadow-sm transition-all duration-150 flex flex-col justify-between p-1.5 select-none text-left ${
        selected
          ? '-translate-y-3 sm:-translate-y-4 border-amber-500 ring-2 ring-amber-400/50 shadow-md z-20'
          : 'border-stone-300 hover:-translate-y-1.5 hover:border-amber-300'
      } ${red ? 'text-red-600' : 'text-stone-900'}`}
    >
      <div className="flex flex-col items-start leading-none">
        <span className={`font-bold ${isJoker ? 'text-[11px]' : 'text-sm sm:text-base'}`}>
          {isJoker ? (card.rank === 17 ? '大王' : '小王') : card.label}
        </span>
        {!isJoker && <span className="text-xs mt-0.5">{card.suit}</span>}
      </div>
      <div
        className={`self-end leading-none ${
          isJoker ? 'text-base sm:text-xl font-serif font-bold' : 'text-lg sm:text-2xl'
        }`}
      >
        {isJoker ? '★' : card.suit}
      </div>
    </button>
  );
};

export const DouDizhuGame: React.FC<DouDizhuGameProps> = ({
  llmConfig,
  onOpenLLMConfig,
  onStatsUpdated,
}) => {
  const [hands, setHands] = useState<[Card[], Card[], Card[]]>([[], [], []]);
  const [bottomCards, setBottomCards] = useState<Card[]>([]);
  const [phase, setPhase] = useState<Phase>('bidding');
  const [currentTurn, setCurrentTurn] = useState<SeatIndex>(0);
  const [landlordSeat, setLandlordSeat] = useState<SeatIndex | null>(null);

  // Bidding state
  const [bidTurnsDone, setBidTurnsDone] = useState<number>(0);
  const [maxBid, setMaxBid] = useState<number>(0);
  const [highestBidder, setHighestBidder] = useState<SeatIndex | null>(null);

  // Playing state
  const [lastPlay, setLastPlay] = useState<{ seat: SeatIndex; combo: HandCombo } | null>(null);
  const [passCount, setPassCount] = useState<number>(0);
  const [seatActions, setSeatActions] = useState<Record<SeatIndex, TableAction | null>>({
    0: null,
    1: null,
    2: null,
  });
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [hintIndex, setHintIndex] = useState<number>(0);
  const [multiplier, setMultiplier] = useState<number>(1);
  const [winnerSeat, setWinnerSeat] = useState<SeatIndex | null>(null);
  const [playedCards, setPlayedCards] = useState<Card[]>([]);
  const [playHistory, setPlayHistory] = useState<DouDizhuHistoryEntry[]>([]);

  // Config & UI state (drawer hidden by default)
  const [showConfig, setShowConfig] = useState(false);
  const [useLLM, setUseLLM] = useState<boolean>(() => isLLMReady(llmConfig));
  const [difficulty, setDifficulty] = useState<DouDizhuDifficulty>('hard');
  const [thinking, setThinking] = useState<boolean>(false);
  const [warning, setWarning] = useState<string | null>(null);
  const [statusBanner, setStatusBanner] = useState<string>('新局开始，请叫分抢地主');

  const gameIdRef = useRef<number>(0);
  const llmReady = isLLMReady(llmConfig);

  const startNewGame = () => {
    gameIdRef.current += 1;
    const { hands: dealt, bottom } = dealDeck();
    const firstBidder = Math.floor(Math.random() * 3) as SeatIndex;
    setHands(dealt);
    setBottomCards(bottom);
    setPhase('bidding');
    setCurrentTurn(firstBidder);
    setLandlordSeat(null);
    setBidTurnsDone(0);
    setMaxBid(0);
    setHighestBidder(null);
    setLastPlay(null);
    setPassCount(0);
    setSeatActions({ 0: null, 1: null, 2: null });
    setSelectedIds(new Set());
    setHintIndex(0);
    setMultiplier(1);
    setWinnerSeat(null);
    setPlayedCards([]);
    setPlayHistory([]);
    setThinking(false);
    setWarning(null);
    setStatusBanner(
      firstBidder === 0 ? '轮到你先叫分，选择 1~3 分抢地主' : `${SEAT_NAMES[firstBidder]}先叫分...`
    );
    sound.playStoneClick(120);
  };

  useEffect(() => {
    startNewGame();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Finalize landlord once bidding completes
  const finalizeLandlord = (
    chosenLandlord: SeatIndex,
    finalBid: number,
    currentHands: [Card[], Card[], Card[]],
    bottom: Card[]
  ) => {
    const nextHands: [Card[], Card[], Card[]] = [
      chosenLandlord === 0 ? sortCards([...currentHands[0], ...bottom]) : currentHands[0],
      chosenLandlord === 1 ? sortCards([...currentHands[1], ...bottom]) : currentHands[1],
      chosenLandlord === 2 ? sortCards([...currentHands[2], ...bottom]) : currentHands[2],
    ];
    setHands(nextHands);
    setLandlordSeat(chosenLandlord);
    setMultiplier(Math.max(1, finalBid));
    setPhase('playing');
    setCurrentTurn(chosenLandlord);
    setLastPlay(null);
    setPassCount(0);
    setSeatActions({ 0: null, 1: null, 2: null });
    setSelectedIds(new Set());
    setHintIndex(0);
    setStatusBanner(
      `${SEAT_NAMES[chosenLandlord]}成为地主（底分 ${Math.max(1, finalBid)} 分），获得 3 张底牌并先出牌！`
    );
    sound.playDay();
  };

  const applyBid = (seat: SeatIndex, score: number) => {
    sound.playStoneClick(score > 0 ? 150 + score * 40 : -60);
    playPresetVoice(`ddz_bid_${score}` as PresetVoiceKey);

    const nextMax = score > maxBid ? score : maxBid;
    const nextHighest = score > maxBid ? seat : highestBidder;
    const nextDone = bidTurnsDone + 1;

    setSeatActions((prev) => ({
      ...prev,
      [seat]: { type: 'bid', bid: score },
    }));

    // 3 points immediately wins landlord
    if (score === 3) {
      setMaxBid(3);
      setHighestBidder(seat);
      setBidTurnsDone(nextDone);
      finalizeLandlord(seat, 3, hands, bottomCards);
      return;
    }

    if (nextDone >= 3) {
      if (nextHighest !== null && nextMax > 0) {
        finalizeLandlord(nextHighest, nextMax, hands, bottomCards);
      } else {
        // Nobody bid -> assign human as 1-point landlord so game flows smoothly
        finalizeLandlord(0, 1, hands, bottomCards);
      }
      return;
    }

    setMaxBid(nextMax);
    setHighestBidder(nextHighest);
    setBidTurnsDone(nextDone);
    const nxt = nextSeat(seat);
    setCurrentTurn(nxt);
    setStatusBanner(
      nxt === 0
        ? `当前最高 ${nextMax} 分，轮到你叫分`
        : `${SEAT_NAMES[seat]}${score > 0 ? `叫 ${score} 分` : '不叫'}，轮到${SEAT_NAMES[nxt]}...`
    );
  };

  const applyPlay = (
    seat: SeatIndex,
    combo: HandCombo | null,
    reason?: string,
    byLLM?: boolean
  ) => {
    if (!combo) {
      sound.playStoneClick(-90);
      playPresetVoice('ddz_pass');
      const nextPass = passCount + 1;
      setPlayHistory((prev) => [...prev, { seat, type: 'pass' }]);
      setSeatActions((prev) => ({
        ...prev,
        [seat]: { type: 'pass', reason, byLLM },
      }));

      const nxt = nextSeat(seat);
      if (nextPass >= 2 && lastPlay) {
        // Trick cleared, lastPlay.seat leads freely
        setLastPlay(null);
        setPassCount(0);
        setCurrentTurn(lastPlay.seat);
        setSelectedIds(new Set());
        setHintIndex(0);
        setStatusBanner(`${SEAT_NAMES[lastPlay.seat]}获得牌权，可自由出牌`);
      } else {
        setPassCount(nextPass);
        setCurrentTurn(nxt);
        setSelectedIds(new Set());
        setHintIndex(0);
        setStatusBanner(`${SEAT_NAMES[seat]}选择不出，轮到${SEAT_NAMES[nxt]}`);
      }
      return;
    }

    // Play cards
    const playedIdSet = new Set(combo.cards.map((c) => c.id));
    const remaining = hands[seat].filter((c) => !playedIdSet.has(c.id));
    const nextHands: [Card[], Card[], Card[]] = [
      seat === 0 ? remaining : hands[0],
      seat === 1 ? remaining : hands[1],
      seat === 2 ? remaining : hands[2],
    ];

    const getComboVoiceKey = (c: HandCombo): PresetVoiceKey => {
      if (c.type === 'single') return `ddz_s_${c.mainRank}` as PresetVoiceKey;
      if (c.type === 'pair') return `ddz_p_${c.mainRank}` as PresetVoiceKey;
      if (c.type === 'triple') return `ddz_t_${c.mainRank}` as PresetVoiceKey;
      if (c.type === 'rocket') return 'ddz_rocket';
      if (c.type === 'bomb') return 'ddz_bomb';
      if (c.type === 'triple_one') return 'ddz_triple_one';
      if (c.type === 'triple_pair') return 'ddz_triple_pair';
      if (c.type === 'straight') return 'ddz_straight';
      if (c.type === 'pair_straight') return 'ddz_pair_straight';
      if (c.type === 'airplane') return 'ddz_airplane';
      if (c.type === 'airplane_single') return 'ddz_airplane_single';
      if (c.type === 'airplane_pair') return 'ddz_airplane_pair';
      if (c.type === 'four_two_single') return 'ddz_four_two_single';
      return 'ddz_four_two_pair';
    };

    if (combo.type === 'rocket' || combo.type === 'bomb') {
      sound.playCapture();
      setMultiplier((m) => m * 2);
    } else {
      sound.playPieceMove();
    }

    const comboKey = getComboVoiceKey(combo);

    if (remaining.length > 0) {
      if (remaining.length === 1 || remaining.length === 2) {
        void playPresetVoiceAsync(comboKey).then((ok) => {
          if (ok) {
            playPresetVoice(remaining.length === 1 ? 'ddz_one_left' : 'ddz_two_left', {
              interrupt: false,
            });
          }
        });
      } else {
        playPresetVoice(comboKey);
      }
    }

    setHands(nextHands);
    setPlayedCards((prev) => [...prev, ...combo.cards]);
    setPlayHistory((prev) => [...prev, { seat, type: 'play', combo }]);
    setLastPlay({ seat, combo });
    setPassCount(0);
    setSeatActions((prev) => ({
      ...prev,
      [seat]: { type: 'play', combo, reason, byLLM },
    }));
    setSelectedIds(new Set());
    setHintIndex(0);

    // Check win
    if (remaining.length === 0) {
      setWinnerSeat(seat);
      setPhase('game_over');
      const humanIsLandlord = landlordSeat === 0;
      const landlordWon = seat === landlordSeat;
      const humanWon = humanIsLandlord ? landlordWon : !landlordWon;
      if (humanWon) {
        sound.playWin();
        recordGameOutcome('doudizhu', 'win');
      } else {
        sound.playLose();
        recordGameOutcome('doudizhu', 'loss');
      }
      void playPresetVoiceAsync(comboKey).then(() => {
        playPresetVoice(humanWon ? 'win' : 'lose', { interrupt: false });
      });
      onStatsUpdated?.();
      setStatusBanner(
        humanWon
          ? `恭喜胜利！${landlordWon ? '地主' : '农民阵营'}率先出完手牌（倍率 ×${
              combo.type === 'bomb' || combo.type === 'rocket' ? multiplier * 2 : multiplier
            }）`
          : `遗憾惜败，${SEAT_NAMES[seat]}（${landlordWon ? '地主' : '农民'}）率先走完！`
      );
      return;
    }

    const nxt = nextSeat(seat);
    setCurrentTurn(nxt);
    setStatusBanner(
      `${SEAT_NAMES[seat]}打出「${combo.name}」${
        remaining.length === 1 ? '（报单！）' : remaining.length === 2 ? '（报双！）' : ''
      }`
    );
  };

  // AI turn driver (both bidding and playing)
  useEffect(() => {
    if (phase === 'game_over' || currentTurn === 0) return;

    const myGameId = gameIdRef.current;
    let cancelled = false;

    if (phase === 'bidding') {
      setThinking(true);
      const runBid = async () => {
        await waitForTTSIdle();
        if (cancelled || gameIdRef.current !== myGameId) return;
        const bidDelay = 750 + Math.floor(Math.random() * 350);
        await new Promise((r) => setTimeout(r, bidDelay));
        if (cancelled || gameIdRef.current !== myGameId) return;
        const bid = computeProgramBid(hands[currentTurn], maxBid);
        setThinking(false);
        applyBid(currentTurn, bid);
      };
      runBid();
      return () => {
        cancelled = true;
      };
    }

    if (phase === 'playing' && landlordSeat !== null) {
      setThinking(true);
      const runPlay = async () => {
        await waitForTTSIdle();
        if (cancelled || gameIdRef.current !== myGameId) return;
        const playDelay = (!lastPlay ? 1050 : 900) + Math.floor(Math.random() * 350);
        await new Promise((r) => setTimeout(r, playDelay));
        if (cancelled || gameIdRef.current !== myGameId) return;
        try {
          const res = await computeDouDizhuPlay(
            {
              seat: currentTurn,
              landlordSeat,
              hand: hands[currentTurn],
              cardCounts: [hands[0].length, hands[1].length, hands[2].length],
              lastPlay,
              bottomCards,
              playedCards,
              history: playHistory,
            },
            difficulty,
            useLLM && llmReady,
            llmConfig
          );
          if (cancelled || gameIdRef.current !== myGameId) return;
          if (res.warning) setWarning(res.warning);
          setThinking(false);
          applyPlay(currentTurn, res.combo, res.reason, res.byLLM);
        } catch (err: unknown) {
          if (cancelled || gameIdRef.current !== myGameId) return;
          setWarning(err instanceof Error ? err.message : String(err));
          setThinking(false);
        }
      };
      runPlay();
      return () => {
        cancelled = true;
      };
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, currentTurn, landlordSeat, bidTurnsDone, passCount]);

  // Human selected cards & validation
  const humanHand = hands[0];
  const isHumanTurn = currentTurn === 0 && phase === 'playing';
  const isHumanLeading = !lastPlay || lastPlay.seat === 0;

  const selectedCards = useMemo(
    () => humanHand.filter((c) => selectedIds.has(c.id)),
    [humanHand, selectedIds]
  );

  const selectedCombo = useMemo(() => classifyHand(selectedCards), [selectedCards]);

  const canHumanPlaySelected = useMemo(() => {
    if (!isHumanTurn || !selectedCombo) return false;
    if (isHumanLeading) return true;
    return canBeat(selectedCombo, lastPlay!.combo);
  }, [isHumanTurn, selectedCombo, isHumanLeading, lastPlay]);

  const toggleCard = (id: string) => {
    if (phase !== 'playing') return;
    sound.playStoneClick(40);
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleHumanPlay = () => {
    if (!canHumanPlaySelected || !selectedCombo) return;
    applyPlay(0, selectedCombo, '玩家出牌', false);
  };

  const handleHumanPass = () => {
    if (!isHumanTurn || isHumanLeading) return;
    applyPlay(0, null, '玩家不出', false);
  };

  const handleHumanHint = () => {
    if (!isHumanTurn) return;
    const options = isHumanLeading
      ? findLeadingPlays(humanHand)
      : findBeatingPlays(humanHand, lastPlay!.combo);
    if (options.length === 0) {
      setStatusBanner('当前没有可压制的牌型，请选择“不出”');
      sound.playStoneClick(-80);
      return;
    }
    const picked = options[hintIndex % options.length];
    setHintIndex((i) => i + 1);
    setSelectedIds(new Set(picked.cards.map((c) => c.id)));
    sound.playStoneClick(180);
  };

  const getSeatAvatar = (seat: SeatIndex): AvatarId => {
    if (landlordSeat === seat) return 'ddz_landlord';
    if (seat === 0) return landlordSeat === null ? 'player' : 'ddz_farmer_a';
    if (seat === 1) return 'ddz_farmer_a';
    return 'ddz_farmer_b';
  };

  const renderRoleBadge = (seat: SeatIndex) => {
    if (landlordSeat === null) return null;
    const isLL = seat === landlordSeat;
    return (
      <span
        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
          isLL
            ? 'bg-amber-100 text-amber-800 border-amber-300'
            : 'bg-sky-50 text-sky-700 border-sky-200'
        }`}
      >
        {isLL ? <Crown className="w-3 h-3" /> : <Users className="w-3 h-3" />}
        {isLL ? '地主' : '农民'}
      </span>
    );
  };

  const renderSeatAction = (seat: SeatIndex) => {
    const act = seatActions[seat];
    if (!act) {
      return (
        <div className="h-14 flex items-center justify-center text-xs text-stone-400">
          {phase === 'bidding' && currentTurn === seat ? '思考叫分中...' : '等待出牌'}
        </div>
      );
    }
    if (act.type === 'bid') {
      return (
        <div className="h-14 flex items-center justify-center">
          <span
            className={`px-3 py-1 rounded-full text-xs font-semibold border ${
              act.bid && act.bid > 0
                ? 'bg-amber-50 text-amber-700 border-amber-200'
                : 'bg-stone-100 text-stone-500 border-stone-200'
            }`}
          >
            {act.bid && act.bid > 0 ? `叫 ${act.bid} 分` : '不叫'}
          </span>
        </div>
      );
    }
    if (act.type === 'pass') {
      return (
        <div className="h-14 flex flex-col items-center justify-center gap-1">
          <span className="px-3 py-1 rounded-full text-xs font-semibold bg-stone-100 text-stone-500 border border-stone-200">
            不出
          </span>
          {act.reason && (
            <span className="text-[10px] text-stone-400 max-w-[190px] truncate">{act.reason}</span>
          )}
        </div>
      );
    }
    if (act.type === 'play' && act.combo) {
      return (
        <div className="flex flex-col items-center gap-1">
          <div className="flex items-center justify-center">
            {act.combo.cards.map((c, idx) => (
              <div key={c.id} className={idx === 0 ? '' : '-ml-4 sm:-ml-3.5'}>
                <PokerCardView card={c} compact />
              </div>
            ))}
          </div>
          <div className="flex items-center gap-1.5 text-[10px] text-stone-500">
            <span className="font-semibold text-amber-700">{act.combo.name}</span>
            {act.reason && <span className="max-w-[170px] truncate">· {act.reason}</span>}
          </div>
        </div>
      );
    }
    return null;
  };

  return (
    <div className="relative h-full w-full overflow-hidden bg-white flex flex-col items-center justify-center px-1.5 sm:px-4 pt-12 pb-2 sm:py-4">
      {/* Centered Single-Screen Container */}
      <div className="w-full max-w-5xl h-full max-h-[840px] flex flex-col gap-2">
        {/* Top Compact Control Bar */}
        <div className="shrink-0 flex items-center justify-between gap-1.5 sm:gap-2 bg-white border border-stone-200 rounded-2xl px-2.5 sm:px-3.5 py-1.5 sm:py-2 shadow-sm">
          <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0">
            <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-700 text-[11px] sm:text-xs font-semibold shrink-0">
              <Flame className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
              ×{multiplier}
            </span>
            <span className="text-[11px] sm:text-sm font-medium text-stone-700 truncate">
              {statusBanner}
            </span>
          </div>

          {/* 3 Bottom Cards (底牌) — shown on both mobile & desktop */}
          <div className="flex items-center gap-1 shrink-0">
            <span className="hidden md:inline text-[11px] text-stone-400 mr-0.5">底牌</span>
            {bottomCards.map((c) => (
              <PokerCardView
                key={c.id}
                card={c}
                compact
                faceDown={landlordSeat === null}
              />
            ))}
          </div>

          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            <button
              type="button"
              onClick={startNewGame}
              title="重新开始"
              className="inline-flex items-center gap-1 px-2 sm:px-2.5 py-1.5 rounded-lg text-xs font-medium bg-stone-100 hover:bg-stone-200 text-stone-700 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">重开</span>
            </button>
            <button
              type="button"
              onClick={() => setShowConfig(true)}
              title="配置"
              className="inline-flex items-center gap-1 px-2 sm:px-2.5 py-1.5 rounded-lg text-xs font-medium bg-white border border-stone-200 hover:border-amber-300 hover:text-amber-700 text-stone-700 transition-colors"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">配置</span>
            </button>
          </div>
        </div>

        {/* Warning toast if LLM fallback occurred */}
        {warning && (
          <div className="shrink-0 flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs">
            <div className="flex items-center gap-1.5 truncate">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{warning}</span>
            </div>
            <button
              type="button"
              onClick={() => setWarning(null)}
              className="text-amber-600 hover:text-amber-900"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Main Centered Card Table */}
        <div className="flex-1 min-h-0 rounded-3xl border border-stone-200 bg-white shadow-sm p-3 sm:p-5 flex flex-col justify-between relative overflow-hidden">
          {/* Subtle decorative tabletop ring */}
          <div className="pointer-events-none absolute inset-4 rounded-2xl border border-dashed border-stone-200/80" />

          {/* Top Row: Left AI (Seat 2) & Right AI (Seat 1) */}
          <div className="relative z-10 grid grid-cols-2 gap-2 sm:gap-6">
            {/* Left AI (Seat 2) */}
            <div
              className={`rounded-2xl border p-2 sm:p-3 transition-all ${
                currentTurn === 2 && phase !== 'game_over'
                  ? 'border-amber-400 bg-amber-50/40 shadow-sm'
                  : 'border-stone-200 bg-stone-50/60'
              }`}
            >
              <div className="flex items-center justify-between gap-1 sm:gap-2 mb-1.5 sm:mb-2">
                <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                  <GameAvatar
                    id={getSeatAvatar(2)}
                    className="w-7 h-7 sm:w-9 sm:h-9 ring-2 ring-white shadow-sm"
                  />
                  <div className="flex flex-col sm:flex-row sm:items-center gap-0.5 sm:gap-1.5 min-w-0">
                    <span className="text-[11px] sm:text-sm font-semibold text-stone-900 truncate">左家 AI</span>
                    {renderRoleBadge(2)}
                  </div>
                </div>
                <span
                  className={`px-1.5 sm:px-2 py-0.5 rounded-full text-[10px] sm:text-xs font-bold border shrink-0 ${
                    hands[2].length <= 2 && phase === 'playing'
                      ? 'bg-red-50 text-red-600 border-red-200 animate-pulse'
                      : 'bg-white text-stone-700 border-stone-200'
                  }`}
                >
                  {hands[2].length}张
                </span>
              </div>
              {renderSeatAction(2)}
              {phase === 'game_over' && hands[2].length > 0 && (
                <div className="mt-2 pt-2 border-t border-stone-200/80 flex flex-wrap gap-1">
                  {hands[2].map((c) => (
                    <span
                      key={c.id}
                      className={`text-[10px] px-1.5 py-0.5 rounded border bg-white font-semibold ${
                        isRedCard(c)
                          ? 'text-red-600 border-red-200'
                          : 'text-stone-700 border-stone-200'
                      }`}
                    >
                      {c.suit === 'J' ? c.label : `${c.suit}${c.label}`}
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Right AI (Seat 1) */}
            <div
              className={`rounded-2xl border p-2 sm:p-3 transition-all ${
                currentTurn === 1 && phase !== 'game_over'
                  ? 'border-amber-400 bg-amber-50/40 shadow-sm'
                  : 'border-stone-200 bg-stone-50/60'
              }`}
            >
              <div className="flex items-center justify-between gap-1 sm:gap-2 mb-1.5 sm:mb-2">
                <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                  <GameAvatar
                    id={getSeatAvatar(1)}
                    className="w-7 h-7 sm:w-9 sm:h-9 ring-2 ring-white shadow-sm"
                  />
                  <div className="flex flex-col sm:flex-row sm:items-center gap-0.5 sm:gap-1.5 min-w-0">
                    <span className="text-[11px] sm:text-sm font-semibold text-stone-900 truncate">右家 AI</span>
                    {renderRoleBadge(1)}
                  </div>
                </div>
                <span
                  className={`px-1.5 sm:px-2 py-0.5 rounded-full text-[10px] sm:text-xs font-bold border shrink-0 ${
                    hands[1].length <= 2 && phase === 'playing'
                      ? 'bg-red-50 text-red-600 border-red-200 animate-pulse'
                      : 'bg-white text-stone-700 border-stone-200'
                  }`}
                >
                  {hands[1].length}张
                </span>
              </div>
              {renderSeatAction(1)}
              {phase === 'game_over' && hands[1].length > 0 && (
                <div className="mt-2 pt-2 border-t border-stone-200/80 flex flex-wrap gap-1">
                  {hands[1].map((c) => (
                    <span
                      key={c.id}
                      className={`text-[10px] px-1.5 py-0.5 rounded border bg-white font-semibold ${
                        isRedCard(c)
                          ? 'text-red-600 border-red-200'
                          : 'text-stone-700 border-stone-200'
                      }`}
                    >
                      {c.suit === 'J' ? c.label : `${c.suit}${c.label}`}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Center Desk Area: Human's Last Play / Current Trick / Game Over */}
          <div className="relative z-10 flex-1 min-h-0 flex flex-col items-center justify-center my-2">
            {phase === 'game_over' && winnerSeat !== null ? (
              <div className="text-center space-y-2.5 bg-stone-50 border border-stone-200 rounded-2xl px-6 py-4 shadow-sm">
                <div className="text-lg sm:text-xl font-serif font-bold text-stone-900">
                  {(landlordSeat === 0) === (winnerSeat === landlordSeat)
                    ? '本局胜利！'
                    : '本局惜败'}
                </div>
                <p className="text-xs text-stone-600">
                  {SEAT_NAMES[winnerSeat]}（{winnerSeat === landlordSeat ? '地主' : '农民'}
                  ）率先出完手牌 · 最终倍率 ×{multiplier}
                </p>
                <button
                  type="button"
                  onClick={startNewGame}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-stone-900 text-white hover:bg-stone-800 transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  再来一局
                </button>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-2">
                {thinking && (
                  <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-700 text-xs font-medium">
                    {useLLM && llmReady ? (
                      <Sparkles className="w-3.5 h-3.5 animate-pulse" />
                    ) : (
                      <Cpu className="w-3.5 h-3.5 animate-pulse" />
                    )}
                    {SEAT_NAMES[currentTurn]}思考中...
                  </div>
                )}
                {renderSeatAction(0)}
              </div>
            )}
          </div>

          {/* Bottom Area: Action Bar + Human Hand */}
          <div className="relative z-10 flex flex-col items-center gap-2 pt-2 border-t border-stone-100">
            {/* Human Controls Row */}
            <div className="w-full flex flex-wrap items-center justify-between gap-1.5 sm:gap-2">
              <div className="flex items-center gap-1.5 sm:gap-2">
                <GameAvatar
                  id={getSeatAvatar(0)}
                  className="w-7 h-7 sm:w-8 sm:h-8 ring-2 ring-amber-300 shadow-sm"
                />
                <span className="text-xs sm:text-sm font-semibold text-stone-900">你</span>
                {renderRoleBadge(0)}
                <span className="px-1.5 sm:px-2 py-0.5 rounded-full text-[11px] sm:text-xs font-semibold bg-stone-100 text-stone-600">
                  {humanHand.length}张
                </span>
                {phase === 'playing' && selectedCards.length > 0 && (
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] sm:text-[11px] font-medium border ${
                      canHumanPlaySelected
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-red-50 text-red-600 border-red-200'
                    }`}
                  >
                    {selectedCombo
                      ? canHumanPlaySelected
                        ? `${selectedCombo.name} · 可出`
                        : `${selectedCombo.name} · 管不上`
                      : '牌型不合法'}
                  </span>
                )}
              </div>

              {/* Bidding Buttons */}
              {phase === 'bidding' && currentTurn === 0 && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => applyBid(0, 0)}
                    className="px-3.5 sm:px-3 py-2 sm:py-1.5 rounded-xl text-sm sm:text-xs font-semibold border border-stone-200 bg-white text-stone-600 hover:bg-stone-100 transition-colors"
                  >
                    不叫
                  </button>
                  {[1, 2, 3].map((score) => (
                    <button
                      key={score}
                      type="button"
                      disabled={score <= maxBid}
                      onClick={() => applyBid(0, score)}
                      className={`px-3.5 sm:px-3 py-2 sm:py-1.5 rounded-xl text-sm sm:text-xs font-semibold transition-colors ${
                        score <= maxBid
                          ? 'bg-stone-100 text-stone-400 cursor-not-allowed'
                          : 'bg-amber-600 text-white hover:bg-amber-700 shadow-sm'
                      }`}
                    >
                      {score}分
                    </button>
                  ))}
                </div>
              )}

              {/* Playing Buttons */}
              {phase === 'playing' && isHumanTurn && (
                <div className="flex items-center gap-1.5">
                  {!isHumanLeading && (
                    <button
                      type="button"
                      onClick={handleHumanPass}
                      className="inline-flex items-center gap-1 px-3.5 sm:px-3 py-2 sm:py-1.5 rounded-xl text-sm sm:text-xs font-semibold border border-stone-200 bg-white text-stone-600 hover:bg-stone-100 transition-colors"
                    >
                      <Ban className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                      不出
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleHumanHint}
                    className="inline-flex items-center gap-1 px-3.5 sm:px-3 py-2 sm:py-1.5 rounded-xl text-sm sm:text-xs font-semibold border border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100 transition-colors"
                  >
                    <Lightbulb className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                    提示
                  </button>
                  {selectedIds.size > 0 && (
                    <button
                      type="button"
                      onClick={() => setSelectedIds(new Set())}
                      className="px-2.5 py-2 sm:py-1.5 rounded-xl text-sm sm:text-xs font-medium text-stone-500 hover:text-stone-900"
                    >
                      重选
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={!canHumanPlaySelected}
                    onClick={handleHumanPlay}
                    className={`inline-flex items-center gap-1 px-4 py-2 sm:py-1.5 rounded-xl text-sm sm:text-xs font-semibold transition-colors ${
                      canHumanPlaySelected
                        ? 'bg-stone-900 text-white hover:bg-stone-800 shadow-sm'
                        : 'bg-stone-200 text-stone-400 cursor-not-allowed'
                    }`}
                  >
                    <CheckCircle2 className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                    出牌
                  </button>
                </div>
              )}
            </div>

            {/* Human Cards Fan/Row (Auto-wraps neatly on mobile when >10 cards) */}
            <div className="w-full pt-3 sm:pt-4 pb-1 flex items-end justify-center overflow-visible">
              <div className="flex flex-wrap sm:flex-nowrap items-end justify-center gap-y-1.5 max-w-full">
                {humanHand.map((card, idx) => (
                  <div
                    key={card.id}
                    className={
                      idx === 0
                        ? ''
                        : humanHand.length > 15
                        ? '-ml-3.5 sm:-ml-5'
                        : '-ml-2.5 sm:-ml-3.5'
                    }
                  >
                    <PokerCardView
                      card={card}
                      selected={selectedIds.has(card.id)}
                      onClick={() => toggleCard(card.id)}
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Collapsible Slide-Over Configuration Drawer (Hidden by default) */}
      {showConfig && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-stone-900/15 backdrop-blur-[1px]"
          onClick={() => setShowConfig(false)}
        >
          <div
            className="w-full max-w-xs bg-white h-full border-l border-stone-200 shadow-2xl p-5 flex flex-col justify-between overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-5">
              <div className="flex items-center justify-between pb-3 border-b border-stone-100">
                <div className="flex items-center gap-2 font-serif font-bold text-stone-900">
                  <SlidersHorizontal className="w-4 h-4 text-amber-600" />
                  斗地主配置
                </div>
                <button
                  type="button"
                  onClick={() => setShowConfig(false)}
                  className="p-1 rounded-lg text-stone-400 hover:text-stone-900 hover:bg-stone-100"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* AI Engine Mode */}
              <div className="space-y-2">
                <label className="text-xs font-semibold text-stone-700">AI 对手引擎</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setUseLLM(false)}
                    className={`flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium border transition-colors ${
                      !useLLM
                        ? 'bg-stone-900 text-white border-stone-900'
                        : 'bg-white text-stone-600 border-stone-200 hover:border-stone-300'
                    }`}
                  >
                    <Cpu className="w-3.5 h-3.5" />
                    程序 AI
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (!llmReady) {
                        onOpenLLMConfig();
                        return;
                      }
                      setUseLLM(true);
                    }}
                    className={`flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium border transition-colors ${
                      useLLM && llmReady
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-white text-stone-600 border-stone-200 hover:border-emerald-300'
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    大模型 AI
                  </button>
                </div>
                <button
                  type="button"
                  onClick={onOpenLLMConfig}
                  className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium border border-stone-200 bg-stone-50 text-stone-700 hover:border-amber-300 hover:text-amber-700 transition-colors"
                >
                  <Settings2 className="w-3.5 h-3.5" />
                  {llmReady ? `修改大模型配置 (${llmConfig.model})` : '前往配置前端大模型'}
                </button>
              </div>

              {/* Difficulty */}
              <div className="space-y-2">
                <label className="text-xs font-semibold text-stone-700">程序 AI 难度</label>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'easy', label: '休闲' },
                      { id: 'medium', label: '进阶' },
                      { id: 'hard', label: '大师' },
                    ] as const
                  ).map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => setDifficulty(d.id)}
                      className={`py-2 rounded-xl text-xs font-medium border transition-colors ${
                        difficulty === d.id
                          ? 'bg-amber-50 text-amber-800 border-amber-300 font-semibold'
                          : 'bg-white text-stone-600 border-stone-200 hover:bg-stone-50'
                      }`}
                    >
                      {d.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Rules Summary */}
              <div className="rounded-2xl bg-stone-50 border border-stone-200/80 p-3.5 space-y-1.5 text-[11px] text-stone-600 leading-relaxed">
                <div className="font-semibold text-stone-800">规则说明</div>
                <p>• 支持单张、对子、三带一/对、顺子、连对、飞机、四带二、炸弹与王炸。</p>
                <p>• 每次打出炸弹或王炸，本局倍率翻倍（×2）。</p>
                <p>• 农民 AI 具备队友协同意识，不会盲目浪费大牌压制队友。</p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setShowConfig(false);
                startNewGame();
              }}
              className="w-full py-2.5 rounded-xl bg-stone-900 text-white text-xs font-semibold hover:bg-stone-800 transition-colors"
            >
              重新发牌开局
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
