import React, { useState, useEffect, useRef } from 'react';
import {
  SlidersHorizontal,
  X,
  RotateCcw,
  Sparkles,
  Cpu,
  Send,
  SkipForward,
  Eye,
  EyeOff,
  Loader2,
  Search,
} from 'lucide-react';
import { LLMConfig, isLLMReady } from '../../services/llm';
import { sound } from '../../services/sound';
import { CHARACTER_VOICES, playPresetVoice, speak, waitForTTSIdle } from '../../lib/tts';
import { recordGameOutcome } from '../../services/stats';
import { GameAvatar } from '../../components/GameAvatars';
import {
  CodenamesState,
  createCodenamesGame,
  endGuessTurn,
  revealCard,
  submitClue,
} from './engine';
import { chooseOperativeGuess, generateSpymasterClue } from './ai';

interface CodenamesGameProps {
  llmConfig: LLMConfig;
  onOpenLLMConfig: () => void;
  onStatsUpdated?: () => void;
}

type HumanRole = 'operative' | 'spymaster';

export const CodenamesGame: React.FC<CodenamesGameProps> = ({
  llmConfig,
  onOpenLLMConfig,
  onStatsUpdated,
}) => {
  const [humanRole, setHumanRole] = useState<HumanRole>('operative');
  const [state, setState] = useState<CodenamesState>(() => createCodenamesGame());
  const [clueWord, setClueWord] = useState<string>('');
  const [clueCount, setClueCount] = useState<number>(2);
  const [useLLM, setUseLLM] = useState<boolean>(true);
  const [aiBusy, setAiBusy] = useState<boolean>(false);
  const [statusMsg, setStatusMsg] = useState<string>('红方先手！等待红方队长给出线索');
  const [drawerOpen, setDrawerOpen] = useState<boolean>(false);

  const recordedRef = useRef<boolean>(false);
  const llmReady = isLLMReady(llmConfig);
  const effectiveLLM = useLLM && llmReady;

  const resetGame = (role: HumanRole = humanRole) => {
    setHumanRole(role);
    setState(createCodenamesGame());
    setClueWord('');
    setClueCount(2);
    setAiBusy(false);
    setStatusMsg(
      role === 'operative'
        ? '你是红方特工！等待 AI 红方队长给出暗号...'
        : '你是红方队长！请输入一个线索词引导 AI 队员'
    );
    recordedRef.current = false;
    sound.playStoneClick(80);
  };

  // Record win/loss (Human is always Red Team)
  useEffect(() => {
    if (state.winner && !recordedRef.current) {
      recordedRef.current = true;
      if (state.winner === 'red') {
        sound.playWin();
        playPresetVoice('win');
        recordGameOutcome('codenames', 'win');
      } else {
        sound.playLose();
        if (!state.winReason.includes('杀手')) {
          playPresetVoice('lose');
        }
        recordGameOutcome('codenames', 'loss');
      }
      onStatsUpdated?.();
    }
  }, [state.winner, state.winReason, onStatsUpdated]);

  // Automated AI actions (Red AI Spymaster / Red AI Operative / Blue AI Team)
  useEffect(() => {
    if (state.phase === 'gameover' || state.winner) return;

    const isRedTurn = state.turn === 'red';
    const isHumanAction =
      (isRedTurn && humanRole === 'spymaster' && state.phase === 'clue') ||
      (isRedTurn && humanRole === 'operative' && state.phase === 'guess');

    if (isHumanAction) return;

    let cancelled = false;
    setAiBusy(true);

    const runAI = async () => {
      try {
        await waitForTTSIdle();
        if (cancelled) return;
        const pauseMs = (state.phase === 'clue' ? 950 : 1150) + Math.floor(Math.random() * 300);
        await new Promise((r) => setTimeout(r, pauseMs));
        if (cancelled) return;

        if (state.phase === 'clue') {
          const clue = await generateSpymasterClue(state, state.turn, llmConfig, effectiveLLM);
          if (cancelled) return;
          sound.playDay();
          speak(`${state.turn === 'red' ? '红方' : '蓝方'}暗号，${clue.word}，${clue.count}个`, {
            voice: state.turn === 'red' ? CHARACTER_VOICES.spyRed : CHARACTER_VOICES.spyBlue,
            interrupt: false,
          });
          setStatusMsg(
            `${state.turn === 'red' ? '红方' : '蓝方'}队长给出暗号：「${clue.word} · ${clue.count}」`
          );
          setState((prev) => submitClue(prev, clue));
        } else if (state.phase === 'guess' && state.currentClue) {
          // If AI already guessed `clue.count` times successfully, stop safely rather than risking bonus guess
          const guessedThisTurn = state.currentClue.count + 1 - state.guessesLeft;
          if (guessedThisTurn >= state.currentClue.count) {
            if (!cancelled) {
              setStatusMsg(`${state.turn === 'red' ? '红方' : '蓝方'}特工完成本轮线索，稳妥结束回合`);
              setState((prev) => endGuessTurn(prev));
            }
            return;
          }

          const cardId = await chooseOperativeGuess(state, state.currentClue, llmConfig, effectiveLLM);
          if (cancelled || cardId === null) return;
          const card = state.cards[cardId];
          const { next, outcome } = revealCard(state, cardId);
          if (outcome === 'hit') {
            sound.playStoneClick(150);
            if (!next.winner) playPresetVoice('cn_hit');
            setStatusMsg(`${state.turn === 'red' ? '红方' : '蓝方'}特工猜中了「${card.word}」！`);
          } else if (outcome === 'assassin') {
            sound.playLose();
            playPresetVoice('cn_assassin');
            setStatusMsg(next.winReason);
          } else {
            sound.playCapture();
            setStatusMsg(
              `${state.turn === 'red' ? '红方' : '蓝方'}特工翻开「${card.word}」（${
                outcome === 'neutral' ? '路人' : '敌方特工'
              }），回合结束`
            );
          }
          setState(next);
        }
      } finally {
        if (!cancelled) setAiBusy(false);
      }
    };

    runAI();
    return () => {
      cancelled = true;
    };
  }, [state, humanRole, llmConfig, effectiveLLM]);

  const handleHumanSubmitClue = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = clueWord.trim();
    if (!cleaned || state.turn !== 'red' || state.phase !== 'clue' || humanRole !== 'spymaster') return;
    sound.playDay();
    speak(`红方暗号，${cleaned}，${clueCount}个`, { voice: CHARACTER_VOICES.spyRed });
    setState((prev) =>
      submitClue(prev, {
        team: 'red',
        word: cleaned,
        count: clueCount,
        by: 'human',
      })
    );
    setStatusMsg(`你给出了红方暗号：「${cleaned} · ${clueCount}」，AI 队员思考中...`);
    setClueWord('');
  };

  const handleHumanCardClick = (cardId: number) => {
    if (state.turn !== 'red' || state.phase !== 'guess' || humanRole !== 'operative' || aiBusy) return;
    const card = state.cards[cardId];
    if (!card || card.revealed) return;

    const { next, outcome } = revealCard(state, cardId);
    if (outcome === 'hit') {
      sound.playStoneClick(180);
      if (!next.winner) playPresetVoice('cn_hit');
      setStatusMsg(`漂亮！命中红方特工「${card.word}」`);
    } else if (outcome === 'assassin') {
      sound.playLose();
      playPresetVoice('cn_assassin');
      setStatusMsg(next.winReason);
    } else if (outcome === 'neutral') {
      sound.playCapture();
      setStatusMsg(`「${card.word}」是普通路人，回合切换至蓝方`);
    } else if (outcome === 'opponent') {
      sound.playCapture();
      setStatusMsg(`糟糕！「${card.word}」是蓝方特工，回合结束`);
    }
    setState(next);
  };

  const showKeyColors = humanRole === 'spymaster' || state.phase === 'gameover';
  const canHumanGuess = state.turn === 'red' && state.phase === 'guess' && humanRole === 'operative' && !aiBusy;
  const canHumanClue = state.turn === 'red' && state.phase === 'clue' && humanRole === 'spymaster' && !aiBusy;

  return (
    <div className="relative h-full w-full bg-white flex flex-col items-center justify-center overflow-hidden px-1.5 sm:px-4 pt-12 pb-2 sm:py-3">
      <div className="w-full max-w-4xl h-full max-h-[820px] flex flex-col justify-between gap-2 min-h-0">
        {/* Top Scoreboard & Teams Header */}
        <div className="shrink-0 flex items-center justify-between gap-2 bg-stone-50 border border-stone-200 rounded-2xl px-3 py-1.5 sm:py-2">
          {/* Red Team (Human) */}
          <div className={`flex items-center gap-2 px-2 py-1 rounded-xl ${state.turn === 'red' && !state.winner ? 'bg-rose-50 ring-1 ring-rose-300' : ''}`}>
            <GameAvatar id="spy_red" className="w-8 h-8 sm:w-9 sm:h-9" />
            <div>
              <div className="text-[11px] sm:text-xs font-bold text-rose-700 flex items-center gap-1">
                红方 (你)
                <span className="px-1.5 py-0.5 rounded bg-rose-600 text-white text-[10px]">
                  剩 {state.redRemaining}
                </span>
              </div>
              <div className="text-[10px] text-stone-500">
                {humanRole === 'operative' ? '扮演特工猜词' : '扮演队长出暗号'}
              </div>
            </div>
          </div>

          {/* Center Current Clue Banner */}
          <div className="hidden sm:flex flex-col items-center justify-center min-w-0 px-2">
            {state.currentClue ? (
              <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-white border border-stone-200 shadow-sm">
                <Search className="w-3.5 h-3.5 text-amber-600" />
                <span className="text-xs font-bold text-stone-900">
                  暗号：{state.currentClue.word}
                </span>
                <span className="px-1.5 py-0.5 rounded-full bg-stone-900 text-white text-[11px] font-black">
                  {state.currentClue.count}
                </span>
                <span className="text-[10px] text-stone-400">
                  (可猜 {state.guessesLeft} 次)
                </span>
              </div>
            ) : (
              <div className="text-xs font-medium text-stone-500 flex items-center gap-1.5">
                {aiBusy && <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-600" />}
                <span>{state.winner ? state.winReason : statusMsg}</span>
              </div>
            )}
          </div>

          {/* Blue Team (AI) + Settings */}
          <div className="flex items-center gap-2">
            <div className={`flex items-center gap-2 px-2 py-1 rounded-xl ${state.turn === 'blue' && !state.winner ? 'bg-sky-50 ring-1 ring-sky-300' : ''}`}>
              <div className="text-right">
                <div className="text-[11px] sm:text-xs font-bold text-sky-700 flex items-center justify-end gap-1">
                  <span className="px-1.5 py-0.5 rounded bg-sky-600 text-white text-[10px]">
                    剩 {state.blueRemaining}
                  </span>
                  蓝方 AI
                </div>
                <div className="text-[10px] text-stone-500">
                  {effectiveLLM ? '大模型双人组' : '程序特工组'}
                </div>
              </div>
              <GameAvatar id="spy_blue" className="w-8 h-8 sm:w-9 sm:h-9" />
            </div>

            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="p-2 rounded-xl bg-white border border-stone-200 text-stone-600 hover:text-stone-900 shadow-sm"
              title="游戏设置"
            >
              <SlidersHorizontal className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Mobile Clue / Status Strip */}
        <div className="shrink-0 flex sm:hidden items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-stone-50 border border-stone-200 text-sm">
          {state.currentClue ? (
            <div className="flex items-center gap-1.5 font-bold text-stone-900">
              <span>暗号：{state.currentClue.word}</span>
              <span className="px-1.5 py-0.5 rounded bg-stone-900 text-white text-[10px]">
                {state.currentClue.count}
              </span>
              <span className="text-[10px] text-stone-500 font-normal">剩{state.guessesLeft}次</span>
            </div>
          ) : (
            <span className="truncate text-stone-600">{state.winner ? state.winReason : statusMsg}</span>
          )}
          {aiBusy && <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-600 shrink-0" />}
        </div>

        {/* 5x5 Word Grid */}
        <div className="flex-1 min-h-0 grid grid-cols-5 grid-rows-5 gap-1.5 sm:gap-2.5">
          {state.cards.map((card) => {
            let styleClass = 'bg-white border-stone-200 text-stone-800 hover:border-stone-400';

            if (card.revealed) {
              if (card.team === 'red') {
                styleClass = 'bg-rose-500 border-rose-600 text-white shadow-inner';
              } else if (card.team === 'blue') {
                styleClass = 'bg-sky-600 border-sky-700 text-white shadow-inner';
              } else if (card.team === 'assassin') {
                styleClass = 'bg-stone-900 border-amber-400 text-amber-300 ring-2 ring-amber-400';
              } else {
                styleClass = 'bg-stone-200 border-stone-300 text-stone-500 line-through';
              }
            } else if (showKeyColors) {
              if (card.team === 'red') {
                styleClass = 'bg-rose-50 border-rose-300 text-rose-900';
              } else if (card.team === 'blue') {
                styleClass = 'bg-sky-50 border-sky-300 text-sky-900';
              } else if (card.team === 'assassin') {
                styleClass = 'bg-stone-900 border-stone-900 text-amber-300';
              } else {
                styleClass = 'bg-stone-50 border-stone-200 text-stone-600';
              }
            }

            return (
              <button
                key={card.id}
                type="button"
                disabled={!canHumanGuess || card.revealed}
                onClick={() => handleHumanCardClick(card.id)}
                className={`relative rounded-xl sm:rounded-2xl border-2 font-bold text-[13px] sm:text-base flex flex-col items-center justify-center p-1 transition-all select-none ${styleClass} ${
                  canHumanGuess && !card.revealed
                    ? 'cursor-pointer hover:-translate-y-0.5 hover:shadow-md active:scale-95'
                    : 'cursor-default'
                }`}
              >
                <span className="leading-tight text-center break-all">{card.word}</span>
                {card.revealed && (
                  <span className="text-[10px] opacity-85 mt-0.5 font-medium">
                    {card.team === 'red'
                      ? '红特工'
                      : card.team === 'blue'
                      ? '蓝特工'
                      : card.team === 'assassin'
                      ? '黑杀手'
                      : '路人'}
                  </span>
                )}
                {!card.revealed && showKeyColors && card.team === 'assassin' && (
                  <span className="text-[10px] text-amber-400 mt-0.5">杀手</span>
                )}
              </button>
            );
          })}
        </div>

        {/* Bottom Action Console */}
        <div className="shrink-0 bg-stone-50 border border-stone-200 rounded-2xl px-3 py-2 flex flex-wrap items-center justify-between gap-2">
          {state.winner ? (
            <div className="w-full flex items-center justify-between gap-2">
              <span className="text-xs sm:text-sm font-bold text-stone-900">
                {state.winner === 'red' ? '🎉 红方胜利！' : '蓝方获胜！'} {state.winReason}
              </span>
              <button
                type="button"
                onClick={() => resetGame()}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-stone-900 text-white text-xs font-semibold hover:bg-stone-800 shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                再来一局
              </button>
            </div>
          ) : canHumanClue ? (
            <form onSubmit={handleHumanSubmitClue} className="w-full flex items-center gap-2">
              <input
                type="text"
                value={clueWord}
                onChange={(e) => setClueWord(e.target.value)}
                placeholder="输入一个中文暗号词（如：海洋）"
                maxLength={8}
                className="flex-1 min-w-0 px-3 py-2 sm:py-1.5 rounded-xl border border-stone-300 bg-white text-base sm:text-sm focus:outline-none focus:border-rose-500"
              />
              <select
                value={clueCount}
                onChange={(e) => setClueCount(Number(e.target.value))}
                className="px-2.5 py-2 sm:py-1.5 rounded-xl border border-stone-300 bg-white text-sm sm:text-xs font-bold text-stone-800"
              >
                {[1, 2, 3, 4].map((n) => (
                  <option key={n} value={n}>
                    关联 {n} 词
                  </option>
                ))}
              </select>
              <button
                type="submit"
                disabled={!clueWord.trim()}
                className="inline-flex items-center gap-1 px-4 py-2 sm:py-1.5 rounded-xl bg-rose-600 text-white text-sm sm:text-xs font-semibold hover:bg-rose-700 disabled:opacity-40 shrink-0"
              >
                <Send className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                发送
              </button>
            </form>
          ) : (
            <div className="w-full flex items-center justify-between gap-2">
              <div className="text-sm sm:text-xs text-stone-600 truncate">
                {canHumanGuess
                  ? `点击上方词语卡片进行推理（本轮还可猜 ${state.guessesLeft} 次）`
                  : statusMsg}
              </div>
              {canHumanGuess && (
                <button
                  type="button"
                  onClick={() => {
                    sound.playStoneClick(40);
                    setStatusMsg('红方主动结束本轮猜词，轮到蓝方');
                    setState((prev) => endGuessTurn(prev));
                  }}
                  className="inline-flex items-center gap-1 px-4 py-2 sm:py-1.5 rounded-xl bg-stone-900 text-white text-sm sm:text-xs font-semibold hover:bg-stone-800 shrink-0"
                >
                  <SkipForward className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                  结束猜词
                </button>
              )}
            </div>
          )}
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
            <div className="space-y-5">
              <div className="flex items-center justify-between border-b border-stone-100 pb-3">
                <h3 className="font-serif font-bold text-base text-stone-900">行动代号 · 设置</h3>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  className="p-1.5 rounded-lg text-stone-400 hover:text-stone-700 hover:bg-stone-100"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Role Switch */}
              <div className="space-y-2">
                <label className="text-xs font-semibold text-stone-600">你的红方身份</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => resetGame('operative')}
                    className={`flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-semibold border ${
                      humanRole === 'operative'
                        ? 'bg-rose-600 text-white border-rose-600'
                        : 'bg-white text-stone-600 border-stone-200'
                    }`}
                  >
                    <EyeOff className="w-3.5 h-3.5" />
                    特工队员 (猜词)
                  </button>
                  <button
                    type="button"
                    onClick={() => resetGame('spymaster')}
                    className={`flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-semibold border ${
                      humanRole === 'spymaster'
                        ? 'bg-rose-600 text-white border-rose-600'
                        : 'bg-white text-stone-600 border-stone-200'
                    }`}
                  >
                    <Eye className="w-3.5 h-3.5" />
                    红方队长 (出题)
                  </button>
                </div>
              </div>

              {/* AI Engine */}
              <div className="space-y-2">
                <label className="text-xs font-semibold text-stone-600">AI 联想法引擎</label>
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
                    语义标签 AI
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
                    大模型脑洞 AI
                  </button>
                </div>
                <p className="text-[11px] text-stone-400">
                  强烈推荐开启大模型，体验真正的“一词串联多义”神级联想！
                </p>
              </div>

              {/* Clue History */}
              {state.clueHistory.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-xs font-semibold text-stone-600">历史暗号记录</div>
                  <div className="space-y-1 max-h-40 overflow-y-auto">
                    {state.clueHistory.map((c, idx) => (
                      <div
                        key={idx}
                        className="flex items-center justify-between text-xs px-2.5 py-1.5 rounded-lg bg-stone-50 border border-stone-100"
                      >
                        <span className={c.team === 'red' ? 'text-rose-600 font-bold' : 'text-sky-600 font-bold'}>
                          {c.team === 'red' ? '红' : '蓝'} · {c.word}
                        </span>
                        <span className="text-stone-500">×{c.count}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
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
              重新洗牌开局
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
