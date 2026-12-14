import React, { useState, useEffect, useRef } from 'react';
import {
  SlidersHorizontal,
  X,
  RotateCcw,
  Sparkles,
  Cpu,
  Heart,
  Shield,
  Skull,
  Play,
  Loader2,
  Eye,
} from 'lucide-react';
import { LLMConfig, isLLMReady } from '../../services/llm';
import { sound } from '../../services/sound';
import { CHARACTER_VOICES, playPresetVoice, speak, waitForTTSIdle } from '../../lib/tts';
import { recordGameOutcome } from '../../services/stats';
import { GameAvatar } from '../../components/GameAvatars';
import {
  LLCardValue,
  LLState,
  LL_CARDS,
  applyLoveLetterPlay,
  createLoveLetterMatch,
  getValidTargets,
  mustPlayCountess,
} from './engine';
import { chooseLoveLetterAIAction } from './ai';

interface LoveLetterGameProps {
  llmConfig: LLMConfig;
  onOpenLLMConfig: () => void;
  onStatsUpdated?: () => void;
}

export const LoveLetterGame: React.FC<LoveLetterGameProps> = ({
  llmConfig,
  onOpenLLMConfig,
  onStatsUpdated,
}) => {
  const [targetHearts, setTargetHearts] = useState<number>(3);
  const [state, setState] = useState<LLState>(() => createLoveLetterMatch(3));
  const [selectedCardIdx, setSelectedCardIdx] = useState<0 | 1 | null>(null);
  const [selectedTarget, setSelectedTarget] = useState<number | null>(null);
  const [guardGuess, setGuardGuess] = useState<LLCardValue>(3);
  const [useLLM, setUseLLM] = useState<boolean>(false);
  const [aiBusy, setAiBusy] = useState<boolean>(false);
  const [drawerOpen, setDrawerOpen] = useState<boolean>(false);

  const recordedRef = useRef<boolean>(false);
  const llmReady = isLLMReady(llmConfig);
  const effectiveLLM = useLLM && llmReady;

  const resetMatch = (hearts = targetHearts) => {
    setTargetHearts(hearts);
    setState(createLoveLetterMatch(hearts));
    setSelectedCardIdx(null);
    setSelectedTarget(null);
    setAiBusy(false);
    recordedRef.current = false;
    sound.playStoneClick(80);
  };

  const nextRound = () => {
    const hearts = state.players.map((p) => p.hearts);
    setState(createLoveLetterMatch(targetHearts, hearts, state.round + 1));
    setSelectedCardIdx(null);
    setSelectedTarget(null);
    sound.playDay();
  };

  useEffect(() => {
    if (state.matchWinner !== null && !recordedRef.current) {
      recordedRef.current = true;
      if (state.matchWinner === 0) {
        sound.playWin();
        playPresetVoice('win');
        recordGameOutcome('loveletter', 'win');
      } else {
        sound.playLose();
        playPresetVoice('lose');
        recordGameOutcome('loveletter', 'loss');
      }
      onStatsUpdated?.();
    }
  }, [state.matchWinner, onStatsUpdated]);

  // Narrate key eliminations & round wins
  useEffect(() => {
    if (state.matchWinner !== null) return;
    if (state.lastAction.includes('出局') || state.roundWinner !== null) {
      speak(state.lastAction, { voice: CHARACTER_VOICES.narrator });
    }
  }, [state.lastAction, state.roundWinner, state.matchWinner]);

  // AI Turn Loop
  useEffect(() => {
    if (state.roundWinner !== null || state.matchWinner !== null || state.turn === 0) return;
    let cancelled = false;
    setAiBusy(true);

    const runAI = async () => {
      try {
        await waitForTTSIdle();
        if (cancelled) return;
        const aiDelay = 1050 + Math.floor(Math.random() * 350);
        await new Promise((r) => setTimeout(r, aiDelay));
        if (cancelled) return;
        const action = await chooseLoveLetterAIAction(state, llmConfig, effectiveLLM);
        if (cancelled) return;
        sound.playPieceMove();
        setState((prev) => applyLoveLetterPlay(prev, action));
      } finally {
        if (!cancelled) setAiBusy(false);
      }
    };

    runAI();
    return () => {
      cancelled = true;
    };
  }, [state, llmConfig, effectiveLLM]);

  const human = state.players[0];
  const isHumanTurn =
    state.turn === 0 && state.roundWinner === null && state.matchWinner === null && !aiBusy;
  const forceCountess = mustPlayCountess(human.hand);

  const activeCard =
    selectedCardIdx !== null ? human.hand[selectedCardIdx] : undefined;
  const validTargets =
    activeCard !== undefined ? getValidTargets(state, 0, activeCard) : [];
  const needsTarget = validTargets.length > 0;
  const needsGuardGuess = activeCard === 1 && validTargets.length > 0;

  const handleSelectCard = (idx: 0 | 1) => {
    if (!isHumanTurn) return;
    const card = human.hand[idx];
    if (forceCountess && card !== 7) return;
    sound.playStoneClick(50);
    setSelectedCardIdx(idx);
    const targets = getValidTargets(state, 0, card);
    setSelectedTarget(targets[0] ?? null);
  };

  const handleConfirmPlay = () => {
    if (!isHumanTurn || selectedCardIdx === null) return;
    sound.playStoneClick(150);
    setState((prev) =>
      applyLoveLetterPlay(prev, {
        cardIndex: selectedCardIdx,
        targetId: selectedTarget ?? undefined,
        guardGuess: activeCard === 1 ? guardGuess : undefined,
      })
    );
    setSelectedCardIdx(null);
    setSelectedTarget(null);
  };

  return (
    <div className="relative h-full w-full bg-white flex flex-col items-center justify-center overflow-hidden px-1.5 sm:px-4 pt-12 pb-2 sm:py-3">
      <div className="w-full max-w-4xl h-full max-h-[820px] flex flex-col justify-between gap-2 min-h-0">
        {/* Top Bar: Round + Deck + Settings */}
        <div className="shrink-0 flex items-center justify-between gap-2 bg-stone-50 border border-stone-200 rounded-2xl px-3 py-1.5 sm:py-2">
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 rounded-lg bg-rose-100 text-rose-700 text-xs font-bold">
              第 {state.round} 轮
            </span>
            <span className="text-xs text-stone-600 font-medium">
              牌库剩 <strong className="text-stone-900">{state.deck.length}</strong> 张
            </span>
            <span className="hidden sm:inline text-[11px] text-stone-400">
              · 先集齐 {state.targetHearts} 颗爱心获胜
            </span>
          </div>

          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white border border-stone-200 text-xs font-medium text-stone-600 hover:text-stone-900 shadow-sm"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>规则 / 设置</span>
          </button>
        </div>

        {/* 3 AI Opponent Seats */}
        <div className="shrink-0 grid grid-cols-3 gap-2">
          {state.players.slice(1).map((p) => {
            const isTurn = state.turn === p.id && state.roundWinner === null;
            const isTargetable = needsTarget && validTargets.includes(p.id);
            const isChosen = selectedTarget === p.id;
            const revealHand = state.roundWinner !== null && p.alive && p.hand[0];

            return (
              <div
                key={p.id}
                onClick={() => {
                  if (isTargetable) {
                    sound.playStoneClick(40);
                    setSelectedTarget(p.id);
                  }
                }}
                className={`relative rounded-2xl border-2 p-2 sm:p-3 flex flex-col items-center gap-1 bg-white transition-all ${
                  !p.alive
                    ? 'opacity-50 border-stone-200 bg-stone-50'
                    : isChosen && isTargetable
                    ? 'border-rose-500 ring-2 ring-rose-200 bg-rose-50/30 cursor-pointer'
                    : isTargetable
                    ? 'border-amber-300 hover:border-rose-400 cursor-pointer'
                    : isTurn
                    ? 'border-rose-400 bg-rose-50/20'
                    : 'border-stone-200'
                }`}
              >
                {p.protected && p.alive && (
                  <span className="absolute top-1.5 right-1.5 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[11px] font-bold">
                    <Shield className="w-3 h-3" />
                    免疫
                  </span>
                )}
                {!p.alive && (
                  <span className="absolute top-1.5 right-1.5 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-stone-200 text-stone-600 text-[11px] font-bold">
                    <Skull className="w-3 h-3" />
                    出局
                  </span>
                )}

                <div className="relative">
                  <GameAvatar id={p.avatar} className="w-11 h-11 sm:w-12 sm:h-12" />
                  {isTurn && aiBusy && (
                    <span className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-rose-500 text-white flex items-center justify-center">
                      <Loader2 className="w-2.5 h-2.5 animate-spin" />
                    </span>
                  )}
                </div>

                <div className="text-xs sm:text-sm font-bold text-stone-900 truncate max-w-full">
                  {p.name}
                </div>

                {/* Hearts */}
                <div className="flex items-center gap-0.5">
                  {Array.from({ length: state.targetHearts }).map((_, i) => (
                    <Heart
                      key={i}
                      className={`w-3.5 h-3.5 ${
                        i < p.hearts ? 'fill-rose-500 text-rose-500' : 'text-stone-200'
                      }`}
                    />
                  ))}
                </div>

                {/* Revealed Card on Round End */}
                {revealHand && (
                  <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[11px] font-bold">
                    底牌：{LL_CARDS[revealHand].name}({revealHand})
                  </span>
                )}

                {/* Discard History */}
                <div className="flex flex-wrap justify-center gap-1 mt-0.5">
                  {p.discards.length === 0 ? (
                    <span className="text-[11px] text-stone-300">暂无弃牌</span>
                  ) : (
                    p.discards.map((d, i) => (
                      <span
                        key={i}
                        className="px-1.5 py-0.5 rounded bg-stone-100 border border-stone-200 text-[11px] font-bold text-stone-600"
                        title={LL_CARDS[d].name}
                      >
                        {d}{LL_CARDS[d].name.slice(0, 1)}
                      </span>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Center Narrative / Secret Peek Banner */}
        <div className="flex-1 min-h-0 flex flex-col items-center justify-center gap-2 rounded-2xl border border-stone-200 bg-rose-50/35 px-4 py-3 text-center overflow-y-auto">
          <div className="text-sm font-bold text-stone-800 max-w-xl leading-relaxed">
            {state.lastAction}
          </div>
          {state.peekInfo && (
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-sky-50 border border-sky-200 text-sky-800 text-xs font-semibold">
              <Eye className="w-3.5 h-3.5" />
              {state.peekInfo}
            </div>
          )}

          {/* Round / Match Over Controls */}
          {state.roundWinner !== null && (
            <div className="mt-1">
              {state.matchWinner !== null ? (
                <button
                  type="button"
                  onClick={() => resetMatch()}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 sm:py-2 rounded-xl bg-rose-600 text-white text-sm sm:text-xs font-semibold hover:bg-rose-700 shadow-sm"
                >
                  <RotateCcw className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                  开启新一局情书
                </button>
              ) : (
                <button
                  type="button"
                  onClick={nextRound}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 sm:py-2 rounded-xl bg-stone-900 text-white text-sm sm:text-xs font-semibold hover:bg-stone-800 shadow-sm"
                >
                  <Play className="w-4 h-4 sm:w-3.5 sm:h-3.5 fill-current" />
                  进入第 {state.round + 1} 轮
                </button>
              )}
            </div>
          )}

          {/* Target & Guard Guess Inline Selector when human selects a card */}
          {isHumanTurn && selectedCardIdx !== null && (
            <div className="w-full max-w-lg bg-white border border-rose-200 rounded-2xl p-3 shadow-sm space-y-2.5">
              {needsTarget && (
                <div className="flex flex-wrap items-center justify-center gap-1.5 text-sm sm:text-xs">
                  <span className="text-stone-500 font-semibold">选择目标：</span>
                  {validTargets.map((tid) => (
                    <button
                      key={tid}
                      type="button"
                      onClick={() => setSelectedTarget(tid)}
                      className={`px-3 py-1.5 sm:py-1 rounded-lg font-semibold border ${
                        selectedTarget === tid
                          ? 'bg-rose-600 text-white border-rose-600'
                          : 'bg-stone-50 text-stone-700 border-stone-200'
                      }`}
                    >
                      {state.players[tid].name}
                    </button>
                  ))}
                </div>
              )}

              {needsGuardGuess && (
                <div className="flex flex-wrap items-center justify-center gap-1.5 text-xs">
                  <span className="text-stone-500 font-semibold mr-1">猜对方牌：</span>
                  {([2, 3, 4, 5, 6, 7, 8] as LLCardValue[]).map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => setGuardGuess(v)}
                      className={`px-2.5 py-1.5 sm:py-0.5 rounded-lg text-xs sm:text-[11px] font-bold border ${
                        guardGuess === v
                          ? 'bg-indigo-600 text-white border-indigo-600'
                          : 'bg-white text-stone-700 border-stone-200'
                      }`}
                    >
                      {v}·{LL_CARDS[v].name}
                    </button>
                  ))}
                </div>
              )}

              <div className="flex items-center justify-center gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={handleConfirmPlay}
                  className="px-4 py-2 sm:py-1.5 rounded-xl bg-rose-600 text-white text-sm sm:text-xs font-bold hover:bg-rose-700 shadow-sm"
                >
                  确认打出【{activeCard ? LL_CARDS[activeCard].name : ''}】
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedCardIdx(null)}
                  className="px-3.5 py-2 sm:py-1.5 rounded-xl bg-stone-100 text-stone-600 text-sm sm:text-xs font-semibold hover:bg-stone-200"
                >
                  取消
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Bottom Bar: Human Profile + 2 Hand Cards */}
        <div className="shrink-0 bg-white border border-stone-200 rounded-2xl p-2.5 sm:p-3 flex flex-col sm:flex-row items-center justify-between gap-2.5 shadow-sm">
          {/* Human Info */}
          <div className="flex items-center gap-2.5 self-start sm:self-center">
            <GameAvatar id="player" className="w-10 h-10 ring-2 ring-rose-200" />
            <div>
              <div className="flex items-center gap-1.5">
                <span className="text-xs sm:text-sm font-bold text-stone-900">你</span>
                {!human.alive && (
                  <span className="px-1.5 py-0.5 rounded bg-stone-200 text-stone-600 text-[10px] font-bold">
                    本轮出局
                  </span>
                )}
                {human.protected && human.alive && (
                  <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-700 text-[10px] font-bold">
                    侍女免疫
                  </span>
                )}
              </div>
              <div className="flex items-center gap-0.5 mt-0.5">
                {Array.from({ length: state.targetHearts }).map((_, i) => (
                  <Heart
                    key={i}
                    className={`w-3.5 h-3.5 ${
                      i < human.hearts ? 'fill-rose-500 text-rose-500' : 'text-stone-200'
                    }`}
                  />
                ))}
              </div>
            </div>
          </div>

          {/* Human Hand Cards (1 or 2 cards) */}
          <div className="flex items-center justify-center gap-2.5 w-full sm:w-auto">
            {human.hand.map((val, idx) => {
              const def = LL_CARDS[val];
              const lockedByCountess = forceCountess && val !== 7;
              const isSelected = selectedCardIdx === idx;
              const clickable = isHumanTurn && !lockedByCountess;

              return (
                <button
                  key={`${val}-${idx}`}
                  type="button"
                  disabled={!clickable}
                  onClick={() => handleSelectCard(idx as 0 | 1)}
                  className={`flex-1 sm:flex-none sm:w-44 rounded-2xl border-2 p-2.5 text-left transition-all ${
                    def.color
                  } ${
                    isSelected
                      ? 'ring-2 ring-rose-400 -translate-y-1 shadow-md'
                      : clickable
                      ? 'hover:-translate-y-0.5 hover:shadow-sm cursor-pointer'
                      : 'opacity-55 cursor-not-allowed'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-base font-black">{def.name}</span>
                    <span className="w-7 h-7 sm:w-6 sm:h-6 rounded-full bg-white/90 text-stone-900 font-black text-sm sm:text-xs flex items-center justify-center shadow-sm">
                      {def.value}
                    </span>
                  </div>
                  <p className="text-xs sm:text-[11px] opacity-85 mt-1 leading-snug">
                    {def.shortDesc}
                  </p>
                  {lockedByCountess && (
                    <span className="inline-block mt-1 text-[11px] font-bold text-rose-700">
                      必须先打出伯爵夫人
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Slide-Over Config Drawer */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-40 bg-stone-900/20 backdrop-blur-[1px] flex justify-end"
          onClick={() => setDrawerOpen(false)}
        >
          <div
            className="w-80 max-w-[85vw] h-full bg-white border-l border-stone-200 shadow-2xl p-5 flex flex-col justify-between overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-stone-100 pb-3">
                <h3 className="font-serif font-bold text-base text-stone-900">情书 · 牌表与设置</h3>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  className="p-1.5 rounded-lg text-stone-400 hover:text-stone-700 hover:bg-stone-100"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-semibold text-stone-600">胜利目标爱心数</label>
                <div className="grid grid-cols-3 gap-2">
                  {[2, 3, 4].map((h) => (
                    <button
                      key={h}
                      type="button"
                      onClick={() => resetMatch(h)}
                      className={`py-1.5 rounded-xl text-xs font-semibold border ${
                        targetHearts === h
                          ? 'bg-rose-600 text-white border-rose-600'
                          : 'bg-white text-stone-600 border-stone-200'
                      }`}
                    >
                      {h} 颗爱心
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-semibold text-stone-600">AI 对手引擎</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setUseLLM(false)}
                    className={`flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-semibold border ${
                      !effectiveLLM
                        ? 'bg-stone-900 text-white border-stone-900'
                        : 'bg-white text-stone-600 border-stone-200'
                    }`}
                  >
                    <Cpu className="w-3.5 h-3.5" />
                    记牌算法 AI
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (!llmReady) onOpenLLMConfig();
                      else setUseLLM(true);
                    }}
                    className={`flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-semibold border ${
                      effectiveLLM
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-white text-stone-600 border-stone-200'
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    大模型博弈 AI
                  </button>
                </div>
              </div>

              {/* 16-Card Reference Table */}
              <div className="space-y-1.5">
                <div className="text-xs font-semibold text-stone-600">16 张牌库一览</div>
                <div className="space-y-1">
                  {([1, 2, 3, 4, 5, 6, 7, 8] as LLCardValue[]).map((v) => (
                    <div
                      key={v}
                      className="flex items-center justify-between text-[11px] px-2.5 py-1 rounded-lg bg-stone-50 border border-stone-100"
                    >
                      <span className="font-bold text-stone-800">
                        {v} · {LL_CARDS[v].name} (×{LL_CARDS[v].count})
                      </span>
                      <span className="text-stone-500 text-right truncate max-w-[140px]">
                        {LL_CARDS[v].shortDesc}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                resetMatch();
                setDrawerOpen(false);
              }}
              className="mt-4 w-full py-2.5 rounded-xl bg-stone-900 text-white text-xs font-semibold hover:bg-stone-800 flex items-center justify-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              重新开始整场对局
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
