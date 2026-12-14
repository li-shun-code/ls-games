import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bot,
  Cpu,
  Crown,
  Layers,
  Pause,
  Play,
  RotateCcw,
  Settings2,
  Sparkles,
  Swords,
  Trophy,
  X,
  Zap,
} from 'lucide-react';
import { isLLMReady, LLMConfig } from '../../services/llm';
import { sound } from '../../services/sound';
import { recordGameOutcome } from '../../services/stats';
import { ArenaCanvas } from './ArenaCanvas';
import {
  CARD_MAP,
  CARDS,
  DECK_PRESETS,
  getAverageElixir,
  loadSavedDeck,
  saveDeck,
} from './cards';
import {
  createInitialGameState,
  deployCard,
  MAX_ELIXIR,
  stepGameState,
} from './engine';
import { executeLLMMoveOnState, requestLLMTacticalMove } from './llmOpponent';
import {
  BotDifficulty,
  CardCategory,
  GameState,
  OpponentMode,
} from './types';

interface ClashRoyaleGameProps {
  llmConfig: LLMConfig;
  onOpenLLMConfig: () => void;
  onStatsUpdated: () => void;
}

const DIFFICULTY_META: Record<BotDifficulty, { label: string; desc: string }> = {
  casual: { label: '新兵人机', desc: '节奏舒缓，适合练卡' },
  standard: { label: '竞技人机', desc: '懂得解场与双路推进' },
  master: { label: '传奇人机', desc: '精准克制与卡费反打' },
};

const CATEGORY_TABS: { id: 'all' | CardCategory; label: string }[] = [
  { id: 'all', label: '全部(24)' },
  { id: 'tank', label: '近战坦克' },
  { id: 'ranged', label: '远程法师' },
  { id: 'air', label: '空中军团' },
  { id: 'swarm', label: '人海快攻' },
  { id: 'spell', label: '法术' },
  { id: 'building', label: '建筑' },
];

interface HUDState {
  phase: GameState['phase'];
  timeRemaining: number;
  overtime: boolean;
  elixirRate: number;
  playerElixir: number;
  playerCrowns: number;
  enemyCrowns: number;
  hand: string[];
  nextCard: string | null;
  winner: GameState['winner'];
  endReason: string;
  playerCardsPlayed: number;
  enemyCardsPlayed: number;
}

function extractHUD(s: GameState): HUDState {
  return {
    phase: s.phase,
    timeRemaining: s.timeRemaining,
    overtime: s.overtime,
    elixirRate: s.elixirRate,
    playerElixir: s.playerElixir,
    playerCrowns: s.playerCrowns,
    enemyCrowns: s.enemyCrowns,
    hand: [...s.playerDeck.hand],
    nextCard: s.playerDeck.queue[0] ?? null,
    winner: s.winner,
    endReason: s.endReason,
    playerCardsPlayed: s.playerCardsPlayed,
    enemyCardsPlayed: s.enemyCardsPlayed,
  };
}

function formatClock(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r.toString().padStart(2, '0')}`;
}

export const ClashRoyaleGame: React.FC<ClashRoyaleGameProps> = ({
  llmConfig,
  onOpenLLMConfig,
  onStatsUpdated,
}) => {
  const llmReady = isLLMReady(llmConfig);
  const [deck, setDeck] = useState<string[]>(() => loadSavedDeck());
  const [opponentMode, setOpponentMode] = useState<OpponentMode>('bot');
  const [botDifficulty, setBotDifficulty] = useState<BotDifficulty>('standard');
  const [selectedHandIdx, setSelectedHandIdx] = useState<number | null>(null);
  const [deckModalOpen, setDeckModalOpen] = useState(false);
  const [deckCategory, setDeckCategory] = useState<'all' | CardCategory>('all');
  const [swapOutIdx, setSwapOutIdx] = useState<number>(0);
  const [llmStatusText, setLlmStatusText] = useState<string>(
    '选择对手模式与 8 张卡组，点击底部卡牌再点击战场即可出兵！'
  );
  const [llmThinking, setLlmThinking] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const stateRef = useRef<GameState>(createInitialGameState(deck, 'playing'));
  const [hud, setHud] = useState<HUDState>(() => extractHUD(stateRef.current));
  const outcomeRecordedRef = useRef(false);
  const llmInFlightRef = useRef(false);
  const lastLlmCallAtRef = useRef(0);

  const opponentModeRef = useRef<OpponentMode>(opponentMode);
  const botDifficultyRef = useRef<BotDifficulty>(botDifficulty);
  const llmConfigRef = useRef<LLMConfig>(llmConfig);

  useEffect(() => {
    opponentModeRef.current = opponentMode;
  }, [opponentMode]);

  useEffect(() => {
    botDifficultyRef.current = botDifficulty;
  }, [botDifficulty]);

  useEffect(() => {
    llmConfigRef.current = llmConfig;
  }, [llmConfig]);

  useEffect(() => {
    if (!toastMsg) return;
    const t = window.setTimeout(() => setToastMsg(null), 2600);
    return () => window.clearTimeout(t);
  }, [toastMsg]);

  const startNewMatch = useCallback(
    (customDeck?: string[]) => {
      const activeDeck = customDeck ?? deck;
      stateRef.current = createInitialGameState(activeDeck, 'playing');
      outcomeRecordedRef.current = false;
      llmInFlightRef.current = false;
      lastLlmCallAtRef.current = 0;
      setSelectedHandIdx(null);
      setLlmThinking(false);
      setLlmStatusText(
        opponentModeRef.current === 'llm'
          ? `大模型指挥官 (${llmConfigRef.current.model}) 已入场，正在观察战局...`
          : `${DIFFICULTY_META[botDifficultyRef.current].label}已就位，圣水充能中！`
      );
      setHud(extractHUD(stateRef.current));
      sound.playStoneClick(120);
    },
    [deck]
  );

  // Main 60fps simulation loop + periodic HUD sync
  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();
    let hudTimer = 0;

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      const s = stateRef.current;
      if (s.phase === 'playing') {
        const effectiveMode: OpponentMode =
          opponentModeRef.current === 'llm' && isLLMReady(llmConfigRef.current)
            ? 'llm'
            : 'bot';

        stepGameState(s, dt, effectiveMode, botDifficultyRef.current);

        // Trigger async LLM commander every ~3.6s when enough elixir
        if (
          effectiveMode === 'llm' &&
          !llmInFlightRef.current &&
          s.enemyElixir >= 3.5 &&
          now - lastLlmCallAtRef.current > 3600
        ) {
          llmInFlightRef.current = true;
          lastLlmCallAtRef.current = now;
          setLlmThinking(true);
          requestLLMTacticalMove(llmConfigRef.current, s)
            .then((move) => {
              if (move && stateRef.current.phase === 'playing') {
                const ok = executeLLMMoveOnState(stateRef.current, move);
                const cardName = CARD_MAP[move.cardId]?.name ?? move.cardId;
                if (ok) {
                  setLlmStatusText(
                    move.taunt
                      ? `大模型:「${move.taunt}」(${cardName})`
                      : `大模型在${move.lane === 'left' ? '左路' : '右路'}派出【${cardName}】`
                  );
                }
              }
            })
            .catch(() => {
              setLlmStatusText('大模型响应超时，本回合已由战术引擎自动接管');
            })
            .finally(() => {
              llmInFlightRef.current = false;
              setLlmThinking(false);
            });
        }

        if ((stateRef.current.phase as GameState['phase']) === 'ended' && !outcomeRecordedRef.current) {
          outcomeRecordedRef.current = true;
          const outcome =
            s.winner === 'player' ? 'win' : s.winner === 'enemy' ? 'loss' : 'draw';
          recordGameOutcome('clashroyale', outcome);
          onStatsUpdated();
          if (outcome === 'win') sound.playWin();
          else sound.playStoneClick(80);
          setHud(extractHUD(s));
        }
      }

      hudTimer += dt;
      if (hudTimer >= 0.08) {
        hudTimer = 0;
        setHud(extractHUD(s));
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [onStatsUpdated]);

  // Keyboard shortcuts 1-4 to select hand cards, Esc to cancel
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (deckModalOpen) return;
      if (e.key >= '1' && e.key <= '4') {
        const idx = Number(e.key) - 1;
        setSelectedHandIdx((prev) => (prev === idx ? null : idx));
      } else if (e.key === 'Escape') {
        setSelectedHandIdx(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [deckModalOpen]);

  const handleDeployAt = useCallback(
    (worldX: number, worldY: number) => {
      if (selectedHandIdx === null) return;
      const s = stateRef.current;
      if (s.phase !== 'playing') return;
      const cardId = s.playerDeck.hand[selectedHandIdx];
      const card = CARD_MAP[cardId];
      if (!card) return;
      if (s.playerElixir < card.cost) {
        setToastMsg(`圣水不足（需要 ${card.cost} 费）`);
        return;
      }
      const ok = deployCard(s, 'player', selectedHandIdx, worldX, worldY);
      if (ok) {
        sound.playStoneClick(140);
        setSelectedHandIdx(null);
        setHud(extractHUD(s));
      }
    },
    [selectedHandIdx]
  );

  const handleTogglePause = () => {
    const s = stateRef.current;
    if (s.phase === 'playing') {
      s.phase = 'paused';
      setHud(extractHUD(s));
    } else if (s.phase === 'paused') {
      s.phase = 'playing';
      setHud(extractHUD(s));
    }
  };

  const handleSwitchOpponentMode = (mode: OpponentMode) => {
    if (mode === 'llm' && !llmReady) {
      setToastMsg('请先配置大模型 API Key 后即可开启大模型指挥官对战');
      onOpenLLMConfig();
      return;
    }
    setOpponentMode(mode);
    setLlmStatusText(
      mode === 'llm'
        ? `已切换为大模型 AI 指挥官 (${llmConfig.model})`
        : `已切换为${DIFFICULTY_META[botDifficulty].label}`
    );
  };

  const handlePickCardIntoDeck = (cardId: string) => {
    if (deck.includes(cardId)) {
      const idx = deck.indexOf(cardId);
      setSwapOutIdx(idx);
      return;
    }
    const nextDeck = [...deck];
    nextDeck[swapOutIdx] = cardId;
    setDeck(nextDeck);
    saveDeck(nextDeck);
    setSwapOutIdx((swapOutIdx + 1) % 8);
  };

  const handleApplyPreset = (cards: string[], name: string) => {
    setDeck([...cards]);
    saveDeck(cards);
    setToastMsg(`已应用预设卡组：${name}`);
  };

  const selectedCardId =
    selectedHandIdx !== null ? hud.hand[selectedHandIdx] ?? null : null;

  const filteredCatalog =
    deckCategory === 'all'
      ? CARDS
      : CARDS.filter((c) => c.category === deckCategory);

  return (
    <div className="h-full w-full flex flex-col bg-slate-50 text-slate-900 overflow-hidden select-none">
      {/* Top Control & Score Bar */}
      <div className="shrink-0 bg-white border-b border-sky-100 px-3 sm:px-4 pt-2 pb-2 pl-20 pr-14 sm:pl-24 sm:pr-16">
        <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-2">
          {/* Mode Toggle: Bot vs LLM */}
          <div className="flex items-center gap-1.5 flex-wrap">
            <div className="inline-flex rounded-xl bg-slate-100 p-0.5 border border-slate-200">
              <button
                type="button"
                onClick={() => handleSwitchOpponentMode('bot')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold transition-all ${
                  opponentMode === 'bot'
                    ? 'bg-sky-600 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Bot className="w-3.5 h-3.5" />
                <span>人机对战</span>
              </button>
              <button
                type="button"
                onClick={() => handleSwitchOpponentMode('llm')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold transition-all ${
                  opponentMode === 'llm'
                    ? 'bg-sky-600 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>大模型 AI</span>
              </button>
            </div>

            {opponentMode === 'bot' ? (
              <select
                value={botDifficulty}
                onChange={(e) => {
                  const d = e.target.value as BotDifficulty;
                  setBotDifficulty(d);
                  setLlmStatusText(`已切换为${DIFFICULTY_META[d].label}（${DIFFICULTY_META[d].desc}）`);
                }}
                className="text-xs font-semibold bg-white border border-sky-200 text-sky-800 rounded-xl px-2.5 py-1.5 focus:outline-none focus:border-sky-400"
              >
                <option value="casual">新兵人机</option>
                <option value="standard">竞技人机</option>
                <option value="master">传奇人机</option>
              </select>
            ) : (
              <button
                type="button"
                onClick={onOpenLLMConfig}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-medium border border-sky-200 bg-sky-50 text-sky-700 hover:bg-sky-100"
              >
                <Settings2 className="w-3.5 h-3.5" />
                <span className="max-w-[110px] truncate">{llmConfig.model}</span>
              </button>
            )}
          </div>

          {/* Center Scoreboard & Match Timer */}
          <div className="flex items-center gap-2 sm:gap-3">
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-sky-50 border border-sky-200 text-xs font-bold">
              <Crown className="w-3.5 h-3.5 text-sky-600" />
              <span className="text-sky-700">我方 {hud.playerCrowns}</span>
              <span className="text-slate-400">:</span>
              <span className="text-rose-600">{hud.enemyCrowns} 敌方</span>
            </div>

            <div
              className={`px-2.5 py-1 rounded-xl text-xs font-bold border ${
                hud.overtime
                  ? 'bg-rose-50 border-rose-300 text-rose-700'
                  : hud.elixirRate >= 2
                    ? 'bg-amber-50 border-amber-300 text-amber-800'
                    : 'bg-white border-slate-200 text-slate-800'
              }`}
            >
              {hud.overtime ? '加时 ' : ''}
              {formatClock(hud.timeRemaining)}
              {hud.elixirRate > 1 && (
                <span className="ml-1 px-1 py-0.5 rounded bg-sky-600 text-white text-[10px]">
                  {hud.elixirRate}x
                </span>
              )}
            </div>
          </div>

          {/* Right Quick Actions */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                if (stateRef.current.phase === 'playing') {
                  stateRef.current.phase = 'paused';
                  setHud(extractHUD(stateRef.current));
                }
                setDeckModalOpen(true);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-sky-50 border border-sky-200 text-sky-700 hover:bg-sky-100 transition-colors"
            >
              <Layers className="w-3.5 h-3.5" />
              <span>卡组(24选8)</span>
            </button>

            <button
              type="button"
              onClick={handleTogglePause}
              title={hud.phase === 'paused' ? '继续' : '暂停'}
              className="p-1.5 rounded-xl border border-slate-200 bg-white text-slate-600 hover:text-sky-700 hover:border-sky-300"
            >
              {hud.phase === 'paused' ? (
                <Play className="w-4 h-4" />
              ) : (
                <Pause className="w-4 h-4" />
              )}
            </button>

            <button
              type="button"
              onClick={() => startNewMatch()}
              title="重新开局"
              className="p-1.5 rounded-xl border border-slate-200 bg-white text-slate-600 hover:text-sky-700 hover:border-sky-300"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Tactical Status / LLM Commentary Strip */}
      <div className="shrink-0 bg-sky-50/90 border-b border-sky-100 px-3 py-1">
        <div className="max-w-5xl mx-auto flex items-center justify-center gap-2 text-xs text-sky-900">
          {opponentMode === 'llm' ? (
            <Sparkles className={`w-3.5 h-3.5 text-sky-600 shrink-0 ${llmThinking ? 'animate-spin' : ''}`} />
          ) : (
            <Cpu className="w-3.5 h-3.5 text-sky-600 shrink-0" />
          )}
          <span className="truncate">{llmStatusText}</span>
        </div>
      </div>

      {/* Center Arena Viewport */}
      <div className="flex-1 min-h-0 flex items-center justify-center p-2 sm:p-3 overflow-hidden relative">
        <div
          className="relative h-full max-h-full aspect-[18/30] max-w-full rounded-2xl border-2 border-sky-200 bg-emerald-700 shadow-lg overflow-hidden"
        >
          <ArenaCanvas
            stateRef={stateRef}
            selectedCardId={selectedCardId}
            onDeployAt={handleDeployAt}
          />

          {/* Paused Overlay */}
          {hud.phase === 'paused' && !deckModalOpen && (
            <div className="absolute inset-0 bg-slate-900/45 backdrop-blur-xs flex flex-col items-center justify-center gap-3 p-4">
              <div className="bg-white rounded-2xl border border-sky-100 shadow-xl p-5 text-center space-y-3 max-w-xs w-full">
                <div className="text-base font-bold text-slate-900">对战已暂停</div>
                <div className="flex items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={handleTogglePause}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 text-white text-xs font-semibold hover:bg-sky-700"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    继续对战
                  </button>
                  <button
                    type="button"
                    onClick={() => startNewMatch()}
                    className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50"
                  >
                    重开
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Match Ended Overlay */}
          {hud.phase === 'ended' && (
            <div className="absolute inset-0 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4">
              <div className="bg-white rounded-3xl border border-sky-100 shadow-2xl p-6 text-center space-y-4 max-w-xs w-full">
                <div className="mx-auto w-14 h-14 rounded-2xl bg-sky-50 border border-sky-200 flex items-center justify-center text-sky-600">
                  {hud.winner === 'player' ? (
                    <Trophy className="w-8 h-8 text-amber-500" />
                  ) : (
                    <Swords className="w-8 h-8 text-sky-600" />
                  )}
                </div>
                <div>
                  <h2 className="text-xl font-bold text-slate-900">
                    {hud.winner === 'player'
                      ? '胜利！皇室荣耀'
                      : hud.winner === 'enemy'
                        ? '惜败！再接再厉'
                        : '势均力敌 · 平局'}
                  </h2>
                  <p className="text-xs text-slate-500 mt-1">{hud.endReason}</p>
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50 rounded-2xl p-3 border border-slate-100">
                  <div>
                    <div className="text-slate-400">皇冠比分</div>
                    <div className="text-base font-bold text-sky-700 mt-0.5">
                      {hud.playerCrowns} : {hud.enemyCrowns}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400">出牌次数</div>
                    <div className="text-base font-bold text-slate-800 mt-0.5">
                      {hud.playerCardsPlayed} vs {hud.enemyCardsPlayed}
                    </div>
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => startNewMatch()}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-sky-600 text-white text-xs font-semibold hover:bg-sky-700 shadow-sm"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    再来一局
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeckModalOpen(true)}
                    className="px-3.5 py-2.5 rounded-xl border border-sky-200 bg-sky-50 text-sky-700 text-xs font-semibold hover:bg-sky-100"
                  >
                    换卡组
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Elixir Bar & 4-Card Hand Dock */}
      <div className="shrink-0 bg-white border-t border-sky-100 px-2.5 sm:px-4 pt-2 pb-2.5 shadow-[0_-4px_16px_rgba(15,23,42,0.04)]">
        <div className="max-w-xl mx-auto space-y-2">
          {/* Elixir Progress Bar */}
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-sky-600 text-white text-xs font-bold shrink-0">
              <Zap className="w-3.5 h-3.5 fill-current" />
              <span>{Math.floor(hud.playerElixir)}</span>
              <span className="text-sky-200 font-normal">/10</span>
            </div>
            <div className="flex-1 h-3.5 rounded-full bg-slate-100 border border-slate-200 overflow-hidden relative">
              <div
                className="h-full bg-gradient-to-r from-sky-500 to-sky-400 transition-[width] duration-75"
                style={{ width: `${(hud.playerElixir / MAX_ELIXIR) * 100}%` }}
              />
              {/* 10 segment dividers */}
              <div className="absolute inset-0 grid grid-cols-10 pointer-events-none">
                {Array.from({ length: 10 }).map((_, i) => (
                  <div key={i} className="border-r border-white/50 last:border-r-0" />
                ))}
              </div>
            </div>
            <span className="text-[11px] font-semibold text-sky-700 shrink-0">
              {hud.elixirRate}x圣水
            </span>
          </div>

          {/* 4 Hand Cards + Next Card */}
          <div className="flex items-stretch gap-1.5 sm:gap-2">
            <div className="flex-1 grid grid-cols-4 gap-1.5 sm:gap-2">
              {hud.hand.map((cardId, idx) => {
                const card = CARD_MAP[cardId];
                if (!card) return null;
                const affordable = hud.playerElixir >= card.cost;
                const isSelected = selectedHandIdx === idx;
                return (
                  <button
                    key={`${cardId}_${idx}`}
                    type="button"
                    onClick={() =>
                      setSelectedHandIdx((prev) => (prev === idx ? null : idx))
                    }
                    className={`relative rounded-xl border-2 p-1.5 sm:p-2 flex flex-col items-center justify-between transition-all ${
                      isSelected
                        ? 'border-sky-500 bg-sky-50 -translate-y-1.5 shadow-md ring-2 ring-sky-200'
                        : affordable
                          ? 'border-slate-200 bg-white hover:border-sky-300 hover:-translate-y-0.5 shadow-xs'
                          : 'border-slate-200 bg-slate-100 opacity-60'
                    }`}
                  >
                    {/* Cost badge */}
                    <span
                      className={`absolute -top-2 -left-1.5 w-5 h-5 rounded-full text-[11px] font-bold flex items-center justify-center shadow-xs ${
                        affordable
                          ? 'bg-sky-600 text-white'
                          : 'bg-slate-400 text-white'
                      }`}
                    >
                      {card.cost}
                    </span>

                    {/* Keybind hint on desktop */}
                    <span className="hidden sm:inline absolute top-1 right-1.5 text-[10px] text-slate-400 font-mono">
                      {idx + 1}
                    </span>

                    <div className="text-xl sm:text-2xl leading-none mt-0.5">
                      {card.emoji}
                    </div>
                    <div className="text-[11px] sm:text-xs font-bold text-slate-800 truncate w-full text-center mt-1">
                      {card.name}
                    </div>
                    <div className="text-[9px] text-slate-400 truncate w-full text-center">
                      {card.type === 'spell'
                        ? '全图法术'
                        : card.type === 'building'
                          ? '防御建筑'
                          : card.movement === 'air'
                            ? '空中'
                            : card.targets === 'buildings'
                              ? '拆塔'
                              : '地面'}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Next Card Preview */}
            {hud.nextCard && CARD_MAP[hud.nextCard] && (
              <div className="w-14 sm:w-16 shrink-0 rounded-xl border border-dashed border-sky-200 bg-sky-50/50 p-1.5 flex flex-col items-center justify-center text-center">
                <span className="text-[9px] font-semibold text-sky-600">下张</span>
                <span className="text-lg leading-none my-0.5">
                  {CARD_MAP[hud.nextCard].emoji}
                </span>
                <span className="text-[10px] text-slate-600 truncate w-full">
                  {CARD_MAP[hud.nextCard].name}
                </span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Deck Builder Modal (24 Cards -> 8-Card Battle Deck) */}
      {deckModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5">
          <div className="bg-white rounded-3xl border border-sky-100 shadow-2xl w-full max-w-3xl max-h-[90dvh] flex flex-col overflow-hidden">
            {/* Header */}
            <div className="shrink-0 px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
              <div>
                <h2 className="text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
                  <Layers className="w-5 h-5 text-sky-600" />
                  皇室卡组工坊（24 名角色与法术）
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  点击上方槽位再选择下方卡牌即可替换 · 当前均费{' '}
                  <strong className="text-sky-700">{getAverageElixir(deck)}</strong> 圣水
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDeckModalOpen(false)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
              {/* Preset Decks */}
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold text-slate-500">一键预设：</span>
                {DECK_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleApplyPreset(preset.cards, preset.name)}
                    title={preset.desc}
                    className="px-2.5 py-1 rounded-xl text-xs font-semibold border border-sky-200 bg-sky-50 text-sky-700 hover:bg-sky-100 transition-colors"
                  >
                    {preset.name}
                  </button>
                ))}
              </div>

              {/* Active 8-Card Deck Slots */}
              <div className="rounded-2xl bg-sky-50/70 border border-sky-100 p-3">
                <div className="text-xs font-semibold text-sky-900 mb-2">
                  当前出战卡组（选中槽位 #{swapOutIdx + 1} 等待替换）
                </div>
                <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
                  {deck.map((id, idx) => {
                    const c = CARD_MAP[id];
                    if (!c) return null;
                    const active = swapOutIdx === idx;
                    return (
                      <button
                        key={`${id}_${idx}`}
                        type="button"
                        onClick={() => setSwapOutIdx(idx)}
                        className={`relative rounded-xl border-2 p-2 bg-white flex flex-col items-center transition-all ${
                          active
                            ? 'border-sky-600 ring-2 ring-sky-200 shadow-sm'
                            : 'border-slate-200 hover:border-sky-300'
                        }`}
                      >
                        <span className="absolute -top-1.5 -left-1.5 w-4 h-4 rounded-full bg-sky-600 text-white text-[10px] font-bold flex items-center justify-center">
                          {c.cost}
                        </span>
                        <span className="text-xl">{c.emoji}</span>
                        <span className="text-[10px] font-bold text-slate-800 truncate w-full text-center mt-1">
                          {c.name}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Category Tabs */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                {CATEGORY_TABS.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setDeckCategory(tab.id)}
                    className={`shrink-0 px-3 py-1 rounded-xl text-xs font-semibold transition-colors ${
                      deckCategory === tab.id
                        ? 'bg-sky-600 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {/* All 24 Cards Catalog */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {filteredCatalog.map((card) => {
                  const inDeck = deck.includes(card.id);
                  return (
                    <button
                      key={card.id}
                      type="button"
                      onClick={() => handlePickCardIntoDeck(card.id)}
                      className={`text-left rounded-2xl border p-3 transition-all flex items-start gap-2.5 ${
                        inDeck
                          ? 'border-sky-400 bg-sky-50/70'
                          : 'border-slate-200 bg-white hover:border-sky-300 hover:shadow-xs'
                      }`}
                    >
                      <div className="relative shrink-0 w-10 h-10 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-center text-2xl">
                        {card.emoji}
                        <span className="absolute -top-1.5 -left-1.5 w-5 h-5 rounded-full bg-sky-600 text-white text-[10px] font-bold flex items-center justify-center">
                          {card.cost}
                        </span>
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-xs font-bold text-slate-900 truncate">
                            {card.name}
                          </span>
                          {inDeck && (
                            <span className="text-[10px] font-semibold text-sky-700 bg-sky-100 px-1.5 py-0.5 rounded-full shrink-0">
                              已上阵
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500 leading-snug mt-0.5 line-clamp-2">
                          {card.summary}
                        </p>
                        <div className="flex flex-wrap gap-1.5 mt-1.5 text-[10px] text-slate-400">
                          {card.hp && <span>血 {card.hp}</span>}
                          {(card.damage || card.spellDamage) && (
                            <span>攻 {card.damage ?? card.spellDamage}</span>
                          )}
                          {card.count && card.count > 1 && <span>数量 ×{card.count}</span>}
                          {card.movement === 'air' && (
                            <span className="text-sky-600 font-medium">空中</span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Footer */}
            <div className="shrink-0 px-5 py-3 border-t border-slate-100 bg-slate-50 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeckModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-100"
              >
                返回当前对局
              </button>
              <button
                type="button"
                onClick={() => {
                  setDeckModalOpen(false);
                  startNewMatch(deck);
                }}
                className="px-4 py-2 rounded-xl bg-sky-600 text-white text-xs font-semibold hover:bg-sky-700 shadow-sm"
              >
                使用新卡组开战
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Floating Toast */}
      {toastMsg && (
        <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full bg-slate-900/90 text-white text-xs font-medium shadow-lg pointer-events-none">
          {toastMsg}
        </div>
      )}
    </div>
  );
};
