import React, { useState, useEffect, useRef } from 'react';
import {
  SlidersHorizontal,
  X,
  RotateCcw,
  Sparkles,
  Cpu,
  Bookmark,
  Crown,
  Check,
  Loader2,
  Gem,
} from 'lucide-react';
import { LLMConfig, isLLMReady } from '../../services/llm';
import { sound } from '../../services/sound';
import { playPresetVoice, waitForTTSIdle } from '../../lib/tts';
import { recordGameOutcome } from '../../services/stats';
import { GameAvatar } from '../../components/GameAvatars';
import {
  DevCard,
  GEM_COLORS,
  GEM_META,
  GemColor,
  SplendorAction,
  SplendorState,
  TOKEN_COLORS,
  applySplendorAction,
  canAffordCard,
  createInitialSplendorState,
  totalTokens,
} from './engine';
import { chooseSplendorAIAction } from './ai';

interface SplendorGameProps {
  llmConfig: LLMConfig;
  onOpenLLMConfig: () => void;
  onStatsUpdated?: () => void;
}

export const SplendorGame: React.FC<SplendorGameProps> = ({
  llmConfig,
  onOpenLLMConfig,
  onStatsUpdated,
}) => {
  const [targetPoints, setTargetPoints] = useState<number>(15);
  const [state, setState] = useState<SplendorState>(() => createInitialSplendorState(15));
  const [selectedGems, setSelectedGems] = useState<GemColor[]>([]);
  const [reserveMode, setReserveMode] = useState<boolean>(false);
  const [useLLM, setUseLLM] = useState<boolean>(false);
  const [aiThinking, setAiThinking] = useState<boolean>(false);
  const [aiNote, setAiNote] = useState<string>('');
  const [drawerOpen, setDrawerOpen] = useState<boolean>(false);

  const recordedRef = useRef<boolean>(false);
  const llmReady = isLLMReady(llmConfig);

  const resetGame = (pts = targetPoints) => {
    setState(createInitialSplendorState(pts));
    setSelectedGems([]);
    setReserveMode(false);
    setAiThinking(false);
    setAiNote('');
    recordedRef.current = false;
    sound.playStoneClick(60);
  };

  // Record stats on win/loss
  useEffect(() => {
    if (state.winner && !recordedRef.current) {
      recordedRef.current = true;
      if (state.winner === 'human') {
        sound.playWin();
        playPresetVoice('win');
        recordGameOutcome('splendor', 'win');
      } else if (state.winner === 'ai') {
        sound.playLose();
        playPresetVoice('lose');
        recordGameOutcome('splendor', 'loss');
      } else {
        playPresetVoice('draw');
        recordGameOutcome('splendor', 'draw');
      }
      onStatsUpdated?.();
    }
  }, [state.winner, onStatsUpdated]);

  // Announce noble visit
  useEffect(() => {
    if (!state.winner && state.lastAction.includes('贵族')) {
      playPresetVoice('sp_noble');
    }
  }, [state.lastAction, state.winner]);

  // AI turn effect
  useEffect(() => {
    if (state.winner || state.turn !== 'ai') return;
    let cancelled = false;
    setAiThinking(true);

    const runAI = async () => {
      try {
        await waitForTTSIdle();
        if (cancelled) return;
        const aiDelay = 900 + Math.floor(Math.random() * 350);
        await new Promise((r) => setTimeout(r, aiDelay));
        if (cancelled) return;
        const decision = await chooseSplendorAIAction(state, llmConfig, useLLM && llmReady);
        if (cancelled) return;
        setAiNote(decision.reason || '');
        sound.playPieceMove();
        setState((prev) => applySplendorAction(prev, decision.action));
      } catch {
        if (!cancelled) {
          const fallback = await chooseSplendorAIAction(state, llmConfig, false);
          setAiNote(fallback.reason || '');
          setState((prev) => applySplendorAction(prev, fallback.action));
        }
      } finally {
        if (!cancelled) setAiThinking(false);
      }
    };

    runAI();
    return () => {
      cancelled = true;
    };
  }, [state, llmConfig, useLLM, llmReady]);

  const isHumanTurn = state.turn === 'human' && !state.winner && !aiThinking;

  const executeHumanAction = (action: SplendorAction) => {
    if (!isHumanTurn) return;
    sound.playStoneClick(120);
    setSelectedGems([]);
    setReserveMode(false);
    setState((prev) => applySplendorAction(prev, action));
  };

  const handleGemClick = (color: GemColor) => {
    if (!isHumanTurn || state.bank[color] <= 0) return;
    sound.playStoneClick(20);

    // If clicking the same gem already selected once -> take 2 same if bank >= 4
    if (selectedGems.length === 1 && selectedGems[0] === color) {
      if (state.bank[color] >= 4) {
        executeHumanAction({ type: 'take_same', color });
      } else {
        setSelectedGems([]);
      }
      return;
    }

    if (selectedGems.includes(color)) {
      setSelectedGems((prev) => prev.filter((c) => c !== color));
      return;
    }

    const nextSel = [...selectedGems, color];
    const availDiffCount = GEM_COLORS.filter((c) => state.bank[c] > 0).length;
    if (nextSel.length === 3 || nextSel.length >= availDiffCount) {
      executeHumanAction({ type: 'take_diff', colors: nextSel });
    } else {
      setSelectedGems(nextSel);
    }
  };

  const handleCardClick = (tier: 1 | 2 | 3, slot: number, card: DevCard) => {
    if (!isHumanTurn) return;
    if (reserveMode) {
      if (state.players.human.reserved.length < 3) {
        executeHumanAction({ type: 'reserve_market', tier, slot });
      }
      return;
    }
    if (canAffordCard(state.players.human, card)) {
      executeHumanAction({ type: 'buy_market', tier, slot });
    }
  };

  const renderCard = (card: DevCard | null, tier: 1 | 2 | 3, slot: number) => {
    if (!card) {
      return (
        <div
          key={`${tier}-${slot}`}
          className="rounded-xl border border-dashed border-stone-200 bg-stone-50/60 min-h-[88px] sm:h-[94px] flex items-center justify-center text-xs sm:text-[10px] text-stone-300"
        >
          已售罄
        </div>
      );
    }
    const affordable = isHumanTurn && !reserveMode && canAffordCard(state.players.human, card);
    const canReserve = isHumanTurn && reserveMode && state.players.human.reserved.length < 3;
    const bonusMeta = GEM_META[card.bonus];
    const costEntries = GEM_COLORS.filter((c) => (card.cost[c] ?? 0) > 0);

    return (
      <button
        key={card.id}
        type="button"
        onClick={() => handleCardClick(tier, slot, card)}
        disabled={!affordable && !canReserve}
        className={`relative text-left rounded-xl border p-1.5 sm:p-2 min-h-[88px] sm:h-[94px] flex flex-col justify-between transition-all bg-white ${
          affordable
            ? 'border-emerald-400 ring-2 ring-emerald-200/70 hover:-translate-y-0.5 shadow-sm cursor-pointer'
            : canReserve
            ? 'border-amber-400 ring-2 ring-amber-200/70 hover:-translate-y-0.5 shadow-sm cursor-pointer'
            : 'border-stone-200 opacity-90 cursor-default'
        }`}
      >
        {/* Top Row: Points + Bonus Gem */}
        <div className="flex items-center justify-between gap-1">
          <span
            className={`text-base font-black leading-none ${
              card.points > 0 ? 'text-amber-600' : 'text-stone-300'
            }`}
          >
            {card.points > 0 ? card.points : '·'}
          </span>
          <span
            className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[11px] sm:text-[10px] font-bold border ${bonusMeta.bg} ${bonusMeta.border} ${bonusMeta.text}`}
          >
            <span className={`w-2 h-2 rounded-full ${bonusMeta.dot}`} />
            {bonusMeta.short}
          </span>
        </div>

        {/* Bottom Row: Cost Pills */}
        <div className="flex flex-wrap items-center gap-1">
          {costEntries.map((c) => {
            const m = GEM_META[c];
            return (
              <span
                key={c}
                className={`inline-flex items-center justify-center min-w-[20px] h-[20px] px-1 rounded-full text-[11px] sm:text-[10px] font-bold border ${m.bg} ${m.border} ${m.text}`}
              >
                {card.cost[c]}
              </span>
            );
          })}
        </div>

        {affordable && (
          <span className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-emerald-500 text-white flex items-center justify-center shadow">
            <Check className="w-2.5 h-2.5" />
          </span>
        )}
      </button>
    );
  };

  const human = state.players.human;
  const ai = state.players.ai;

  return (
    <div className="relative h-full w-full bg-white flex flex-col items-center justify-center overflow-hidden px-1.5 sm:px-4 pt-12 pb-2 sm:py-3">
      {/* Main Centered Container */}
      <div className="w-full max-w-4xl h-full max-h-[820px] flex flex-col justify-between gap-1.5 sm:gap-2 min-h-0">
        {/* Top Bar: Opponent HUD + Nobles + Settings */}
        <div className="shrink-0 flex items-center justify-between gap-2 bg-stone-50/90 border border-stone-200 rounded-2xl px-2.5 py-1.5 sm:px-3.5 sm:py-2">
          {/* AI Player */}
          <div className="flex items-center gap-2 min-w-0">
            <div className="relative">
              <GameAvatar id="gem_merchant" className="w-8 h-8 sm:w-10 sm:h-10 ring-2 ring-amber-200" />
              {state.turn === 'ai' && !state.winner && (
                <span className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-amber-500 text-white flex items-center justify-center">
                  <Loader2 className="w-2.5 h-2.5 animate-spin" />
                </span>
              )}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-xs sm:text-sm font-bold text-stone-800 truncate">
                  {ai.name}
                </span>
                <span className="px-1.5 py-0.5 rounded-md bg-amber-100 text-amber-800 text-[11px] font-black">
                  {ai.points}/{state.targetPoints}分
                </span>
              </div>
              <div className="flex items-center gap-1 mt-0.5 overflow-x-auto">
                {GEM_COLORS.map((c) => (
                  <span
                    key={c}
                    className="inline-flex items-center gap-0.5 text-[10px] text-stone-600 bg-white border border-stone-200 rounded px-1"
                    title={`${GEM_META[c].name} 筹码/加成`}
                  >
                    <span className={`w-1.5 h-1.5 rounded-full ${GEM_META[c].dot}`} />
                    {ai.tokens[c]}
                    {ai.bonuses[c] > 0 && (
                      <span className="text-emerald-600 font-bold">+{ai.bonuses[c]}</span>
                    )}
                  </span>
                ))}
                {ai.tokens.gold > 0 && (
                  <span className="text-[10px] font-bold text-amber-700 bg-amber-50 border border-amber-200 rounded px-1">
                    金{ai.tokens.gold}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Nobles Strip (Desktop) + Config Button */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <div className="hidden md:flex items-center gap-1.5">
              {state.nobles.map((n) => (
                <div
                  key={n.id}
                  className="px-2 py-1 rounded-xl bg-amber-50/80 border border-amber-200 flex items-center gap-1.5"
                  title={`${n.name}（满足永久宝石加成自动来访 +3分）`}
                >
                  <Crown className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                  <div className="flex items-center gap-0.5">
                    {GEM_COLORS.filter((c) => (n.req[c] ?? 0) > 0).map((c) => (
                      <span
                        key={c}
                        className={`inline-flex items-center justify-center w-4 h-4 rounded text-[9px] font-bold border ${GEM_META[c].bg} ${GEM_META[c].border} ${GEM_META[c].text}`}
                      >
                        {n.req[c]}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-medium bg-white border border-stone-200 text-stone-600 hover:text-stone-900 hover:border-stone-300 shadow-sm"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">设置</span>
            </button>
          </div>
        </div>

        {/* Status / Mobile Nobles Strip */}
        <div className="shrink-0 flex items-center justify-between gap-2 px-1 text-[11px] sm:text-xs">
          <div className="truncate text-stone-600 font-medium">
            {state.winner ? (
              <span className="font-bold text-amber-700">
                {state.winner === 'human'
                  ? '🎉 恭喜获胜！你成为最耀眼的宝石大亨！'
                  : state.winner === 'ai'
                  ? '威尼斯宝石商率先达成声望目标！'
                  : '双方势均力敌，平局收场！'}
              </span>
            ) : (
              <>
                <span className="inline-block px-1.5 py-0.5 rounded bg-stone-100 text-stone-700 font-semibold mr-1.5">
                  R{state.round}
                </span>
                {state.lastAction}
                {aiNote && state.turn === 'human' && (
                  <span className="hidden sm:inline text-stone-400 ml-1.5">（AI：{aiNote}）</span>
                )}
              </>
            )}
          </div>
          <div className="flex md:hidden items-center gap-1 shrink-0">
            {state.nobles.slice(0, 2).map((n) => (
              <span
                key={n.id}
                className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-lg bg-amber-50 border border-amber-200 text-[10px] text-amber-800 font-semibold"
              >
                <Crown className="w-2.5 h-2.5" />
                {GEM_COLORS.filter((c) => (n.req[c] ?? 0) > 0)
                  .map((c) => `${GEM_META[c].short}${n.req[c]}`)
                  .join('')}
              </span>
            ))}
          </div>
        </div>

        {/* Center Market: 3 Tiers x 4 Cards */}
        <div className="flex-1 min-h-0 flex flex-col justify-center gap-1.5 sm:gap-2 overflow-y-auto py-0.5">
          {([3, 2, 1] as const).map((tier) => (
            <div key={tier} className="grid grid-cols-[26px_repeat(4,minmax(0,1fr))] sm:grid-cols-[44px_repeat(4,minmax(0,1fr))] gap-1.5 sm:gap-2 items-center">
              <div
                className={`h-[82px] sm:h-[94px] rounded-xl border flex flex-col items-center justify-center text-[10px] sm:text-xs font-bold ${
                  tier === 3
                    ? 'bg-sky-50 border-sky-200 text-sky-700'
                    : tier === 2
                    ? 'bg-amber-50 border-amber-200 text-amber-700'
                    : 'bg-emerald-50 border-emerald-200 text-emerald-700'
                }`}
              >
                <span>{tier === 3 ? 'III' : tier === 2 ? 'II' : 'I'}</span>
                <span className="text-[9px] opacity-70">{state.decks[tier].length}</span>
              </div>
              {state.market[tier].map((card, slot) => renderCard(card, tier, slot))}
            </div>
          ))}
        </div>

        {/* Gem Bank Interactive Row */}
        <div className="shrink-0 bg-stone-50 border border-stone-200 rounded-2xl px-2.5 py-2 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 sm:gap-2">
            {GEM_COLORS.map((color) => {
              const m = GEM_META[color];
              const count = state.bank[color];
              const isSelected = selectedGems.includes(color);
              return (
                <button
                  key={color}
                  type="button"
                  disabled={!isHumanTurn || count <= 0}
                  onClick={() => handleGemClick(color)}
                  className={`relative flex items-center gap-1 px-2.5 sm:px-3 py-2 sm:py-1.5 rounded-full border text-sm sm:text-xs font-bold transition-all ${
                    isSelected
                      ? 'ring-2 ring-amber-400 border-amber-500 scale-105 bg-white shadow-sm'
                      : `${m.bg} ${m.border} ${m.text}`
                  } ${!isHumanTurn || count <= 0 ? 'opacity-45 cursor-not-allowed' : 'hover:scale-105 cursor-pointer'}`}
                  title={`点击拿取${m.name}（双击同色拿2枚，需银行≥4枚）`}
                >
                  <span className={`w-3 h-3 sm:w-2.5 sm:h-2.5 rounded-full ${m.dot}`} />
                  <span className="hidden sm:inline">{m.name}</span>
                  <span>{count}</span>
                </button>
              );
            })}
            <div
              className="flex items-center gap-1 px-2.5 py-2 sm:py-1.5 rounded-full border border-amber-300 bg-amber-50 text-amber-800 text-sm sm:text-xs font-bold"
              title="黄金百搭币（预留卡牌时免费获得）"
            >
              <Gem className="w-3.5 h-3.5 sm:w-3 sm:h-3 text-amber-600" />
              <span>{state.bank.gold}</span>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {selectedGems.length > 0 && (
              <button
                type="button"
                onClick={() => executeHumanAction({ type: 'take_diff', colors: selectedGems })}
                className="px-3.5 py-2 sm:px-2.5 sm:py-1.5 rounded-xl bg-emerald-600 text-white text-sm sm:text-xs font-semibold hover:bg-emerald-700 shadow-sm"
              >
                确认拿取 ({selectedGems.length})
              </button>
            )}
            <button
              type="button"
              disabled={!isHumanTurn || human.reserved.length >= 3}
              onClick={() => {
                setSelectedGems([]);
                setReserveMode((r) => !r);
              }}
              className={`inline-flex items-center gap-1 px-3 py-2 sm:px-2.5 sm:py-1.5 rounded-xl text-sm sm:text-xs font-semibold border transition-colors ${
                reserveMode
                  ? 'bg-amber-500 text-white border-amber-600'
                  : 'bg-white text-stone-700 border-stone-200 hover:border-amber-300'
              } disabled:opacity-40`}
            >
              <Bookmark className="w-3.5 h-3.5" />
              <span>{reserveMode ? '取消预留' : `预留(${human.reserved.length}/3)`}</span>
            </button>
            {state.winner && (
              <button
                type="button"
                onClick={() => resetGame()}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold bg-stone-900 text-white hover:bg-stone-800"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                再来一局
              </button>
            )}
          </div>
        </div>

        {/* Bottom Bar: Human Player HUD + Reserved Cards */}
        <div className="shrink-0 bg-white border border-stone-200 rounded-2xl px-2.5 py-1.5 sm:px-3.5 sm:py-2 flex items-center justify-between gap-2 shadow-sm">
          <div className="flex items-center gap-2 min-w-0">
            <GameAvatar id="player" className="w-9 h-9 sm:w-10 sm:h-10 ring-2 ring-emerald-300" />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-xs sm:text-sm font-bold text-stone-900">你</span>
                <span className="px-1.5 py-0.5 rounded-md bg-emerald-100 text-emerald-800 text-[11px] font-black">
                  {human.points}/{state.targetPoints}分
                </span>
                <span className="text-[10px] text-stone-400">
                  筹码 {totalTokens(human.tokens)}/10
                </span>
              </div>
              <div className="flex items-center gap-1 mt-0.5 overflow-x-auto">
                {TOKEN_COLORS.map((c) => {
                  const bonus = c !== 'gold' ? human.bonuses[c] : 0;
                  return (
                    <span
                      key={c}
                      className={`inline-flex items-center gap-0.5 text-[10px] rounded px-1 border ${GEM_META[c].bg} ${GEM_META[c].border} ${GEM_META[c].text}`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${GEM_META[c].dot}`} />
                      {human.tokens[c]}
                      {bonus > 0 && <span className="font-black">+{bonus}</span>}
                    </span>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Human Reserved Cards */}
          <div className="flex items-center gap-1.5 shrink-0">
            {human.reserved.map((card, idx) => {
              const afford = isHumanTurn && canAffordCard(human, card);
              return (
                <button
                  key={card.id}
                  type="button"
                  disabled={!afford}
                  onClick={() => executeHumanAction({ type: 'buy_reserved', index: idx })}
                  title={`预留卡 (${card.tier}级 ${GEM_META[card.bonus].name} +${card.points}分)${afford ? ' - 点击立即购买' : ''}`}
                  className={`px-2 py-1 rounded-lg border text-[10px] font-bold flex items-center gap-1 ${
                    afford
                      ? 'bg-emerald-50 border-emerald-400 text-emerald-800 ring-1 ring-emerald-300 cursor-pointer'
                      : 'bg-stone-50 border-stone-200 text-stone-500 cursor-default'
                  }`}
                >
                  <span className={`w-2 h-2 rounded-full ${GEM_META[card.bonus].dot}`} />
                  <span>{card.points}分</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Full-Height Slide-Over Config Drawer */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-40 bg-stone-900/20 backdrop-blur-[1px] flex justify-end"
          onClick={() => setDrawerOpen(false)}
        >
          <div
            className="w-80 max-w-[85vw] h-full bg-white border-l border-stone-200 shadow-2xl p-5 flex flex-col justify-between overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-5">
              <div className="flex items-center justify-between border-b border-stone-100 pb-3">
                <h3 className="font-serif font-bold text-base text-stone-900">璀璨宝石 · 对局设置</h3>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  className="p-1.5 rounded-lg text-stone-400 hover:text-stone-700 hover:bg-stone-100"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* AI Engine */}
              <div className="space-y-2">
                <label className="text-xs font-semibold text-stone-600">对手 AI 引擎</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setUseLLM(false)}
                    className={`flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-semibold border ${
                      !useLLM
                        ? 'bg-stone-900 text-white border-stone-900'
                        : 'bg-white text-stone-600 border-stone-200'
                    }`}
                  >
                    <Cpu className="w-3.5 h-3.5" />
                    程序策略 AI
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (!llmReady) onOpenLLMConfig();
                      else setUseLLM(true);
                    }}
                    className={`flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-semibold border ${
                      useLLM && llmReady
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-white text-stone-600 border-stone-200'
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    大模型 AI
                  </button>
                </div>
              </div>

              {/* Target Points */}
              <div className="space-y-2">
                <label className="text-xs font-semibold text-stone-600">胜利目标分数</label>
                <div className="grid grid-cols-3 gap-2">
                  {[10, 15, 20].map((pts) => (
                    <button
                      key={pts}
                      type="button"
                      onClick={() => {
                        setTargetPoints(pts);
                        resetGame(pts);
                      }}
                      className={`py-2 rounded-xl text-xs font-semibold border ${
                        targetPoints === pts
                          ? 'bg-amber-600 text-white border-amber-600'
                          : 'bg-white text-stone-600 border-stone-200'
                      }`}
                    >
                      {pts} 分
                    </button>
                  ))}
                </div>
              </div>

              {/* Rules Quick Reference */}
              <div className="rounded-2xl bg-stone-50 border border-stone-200 p-3.5 space-y-1.5 text-xs text-stone-600 leading-relaxed">
                <div className="font-bold text-stone-800">极简规则</div>
                <p>• 每回合四选一：拿 3 种不同宝石 / 双击同色拿 2 枚（需银行≥4）/ 购买绿色高亮卡牌 / 预留 1 张卡并拿 1 黄金。</p>
                <p>• 已购卡牌提供永久宝石折扣，满足贵族要求自动来访 +3 分。</p>
                <p>• 率先达到目标分数且回合数拉平后分高者胜。</p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                resetGame();
                setDrawerOpen(false);
              }}
              className="w-full py-2.5 rounded-xl bg-stone-900 text-white text-xs font-semibold hover:bg-stone-800 flex items-center justify-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              重新开始新局
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
