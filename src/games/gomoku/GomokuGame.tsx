import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  RotateCcw,
  Undo2,
  Cpu,
  Sparkles,
  Trophy,
  Loader2,
  AlertTriangle,
  Settings2,
  Lightbulb,
  Hash,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import {
  BOARD_SIZE,
  COL_LABELS,
  GomokuMove,
  PlayerStone,
  Stone,
  checkWin,
  cloneBoard,
  coordToLabel,
  createEmptyBoard,
  isBoardFull,
} from './engine';
import {
  GomokuDifficulty,
  computeGomokuMove,
  computeProgramGomokuMove,
  evaluateGomokuAdvantage,
} from './ai';
import { LLMConfig, isLLMReady } from '../../services/llm';
import { sound } from '../../services/sound';
import { playPresetVoice, waitForTTSIdle } from '../../lib/tts';
import { recordGameOutcome } from '../../services/stats';
import { GameAvatar } from '../../components/GameAvatars';

interface GomokuGameProps {
  llmConfig: LLMConfig;
  onOpenLLMConfig: () => void;
  onStatsUpdated?: () => void;
}

const STAR_POINTS: [number, number][] = [
  [3, 3],
  [3, 11],
  [7, 7],
  [11, 3],
  [11, 11],
];

export const GomokuGame: React.FC<GomokuGameProps> = ({
  llmConfig,
  onOpenLLMConfig,
  onStatsUpdated,
}) => {
  const [board, setBoard] = useState<Stone[][]>(() => createEmptyBoard());
  const [humanStone, setHumanStone] = useState<PlayerStone>(1);
  const [turn, setTurn] = useState<PlayerStone>(1);
  const [moves, setMoves] = useState<GomokuMove[]>([]);
  const [winLine, setWinLine] = useState<[number, number][] | null>(null);
  const [winner, setWinner] = useState<PlayerStone | 'draw' | null>(null);
  const [difficulty, setDifficulty] = useState<GomokuDifficulty>('medium');
  const [aiEngineMode, setAiEngineMode] = useState<'program' | 'llm'>(() =>
    isLLMReady(llmConfig) ? 'llm' : 'program'
  );
  const [aiThinking, setAiThinking] = useState(false);
  const [lastAiNote, setLastAiNote] = useState<string>('点击棋盘交叉点即可落子，黑棋先手。');
  const [warningMsg, setWarningMsg] = useState<string | null>(null);
  const [hoverCell, setHoverCell] = useState<[number, number] | null>(null);
  const [showNumbers, setShowNumbers] = useState(false);
  const [hintCell, setHintCell] = useState<[number, number] | null>(null);
  const [showConfig, setShowConfig] = useState(false);

  const gameIdRef = useRef(0);
  const recordedWinRef = useRef(false);
  const aiStone: PlayerStone = humanStone === 1 ? 2 : 1;
  const llmAvailable = isLLMReady(llmConfig);
  const effectiveUseLLM = aiEngineMode === 'llm' && llmAvailable;

  useEffect(() => {
    if (!llmAvailable && aiEngineMode === 'llm') {
      setAiEngineMode('program');
    }
  }, [llmAvailable, aiEngineMode]);

  useEffect(() => {
    if (!winner || recordedWinRef.current) return;
    recordedWinRef.current = true;
    if (winner === 'draw') {
      playPresetVoice('draw');
      recordGameOutcome('gomoku', 'draw');
    } else if (winner === humanStone) {
      sound.playWin();
      playPresetVoice('gm_win');
      recordGameOutcome('gomoku', 'win');
    } else {
      sound.playLose();
      playPresetVoice('lose');
      recordGameOutcome('gomoku', 'loss');
    }
    onStatsUpdated?.();
  }, [winner, humanStone, onStatsUpdated]);

  const resetGame = useCallback(
    (newHumanStone: PlayerStone = humanStone) => {
      gameIdRef.current += 1;
      recordedWinRef.current = false;
      setBoard(createEmptyBoard());
      setHumanStone(newHumanStone);
      setTurn(1);
      setMoves([]);
      setWinLine(null);
      setWinner(null);
      setAiThinking(false);
      setWarningMsg(null);
      setHintCell(null);
      setLastAiNote(
        newHumanStone === 1
          ? '新对局已开始，您执黑棋先行。'
          : '新对局已开始，AI 执黑棋先行思考中...'
      );
    },
    [humanStone]
  );

  const applyMove = useCallback(
    (
      row: number,
      col: number,
      stone: PlayerStone,
      meta?: { reason?: string; byLLM?: boolean }
    ) => {
      sound.playStoneClick(stone === 1 ? -35 : 40);
      setHintCell(null);
      setBoard((prev) => {
        if (prev[row][col] !== 0) return prev;
        const next = cloneBoard(prev);
        next[row][col] = stone;

        const win = checkWin(next, row, col, stone);
        if (win) {
          setWinLine(win);
          setWinner(stone);
        } else if (isBoardFull(next)) {
          setWinner('draw');
        } else {
          setTurn(stone === 1 ? 2 : 1);
        }
        return next;
      });
      setMoves((prev) => [...prev, { row, col, stone, ...meta }]);
    },
    []
  );

  useEffect(() => {
    if (winner || turn !== aiStone) return;

    const currentGameId = gameIdRef.current;
    let cancelled = false;

    const runAI = async () => {
      setAiThinking(true);
      setWarningMsg(null);

      await waitForTTSIdle();
      if (cancelled || gameIdRef.current !== currentGameId) return;

      if (!effectiveUseLLM) {
        const thinkMs = 800 + Math.floor(Math.random() * 450);
        await new Promise((r) => setTimeout(r, thinkMs));
      }

      if (cancelled || gameIdRef.current !== currentGameId) return;

      try {
        const moveHistoryLabels = moves.map(
          (m) => `${m.stone === 1 ? '黑' : '白'}:${coordToLabel(m.row, m.col)}`
        );
        const result = await computeGomokuMove(
          board,
          aiStone,
          difficulty,
          effectiveUseLLM,
          llmConfig,
          moveHistoryLabels
        );

        if (cancelled || gameIdRef.current !== currentGameId) return;

        if (result.warning) setWarningMsg(result.warning);
        setLastAiNote(result.reason);
        applyMove(result.row, result.col, aiStone, {
          reason: result.reason,
          byLLM: result.byLLM,
        });
      } catch (err: unknown) {
        if (cancelled || gameIdRef.current !== currentGameId) return;
        setWarningMsg(err instanceof Error ? err.message : 'AI 落子失败');
      } finally {
        if (!cancelled && gameIdRef.current === currentGameId) {
          setAiThinking(false);
        }
      }
    };

    runAI();
    return () => {
      cancelled = true;
    };
  }, [turn, aiStone, winner, board, difficulty, effectiveUseLLM, llmConfig, moves, applyMove]);

  const handleCellClick = (row: number, col: number) => {
    if (winner || aiThinking || turn !== humanStone) return;
    if (board[row][col] !== 0) return;
    setWarningMsg(null);
    applyMove(row, col, humanStone);
  };

  const handleUndo = () => {
    if (aiThinking || moves.length === 0) return;
    gameIdRef.current += 1;
    recordedWinRef.current = false;
    const stepsToPop =
      moves.length >= 2 && moves[moves.length - 1].stone === aiStone ? 2 : 1;
    const remaining = moves.slice(0, moves.length - stepsToPop);

    const rebuilt = createEmptyBoard();
    for (const m of remaining) {
      rebuilt[m.row][m.col] = m.stone;
    }
    setBoard(rebuilt);
    setMoves(remaining);
    setWinLine(null);
    setWinner(null);
    setHintCell(null);
    setTurn(remaining.length % 2 === 0 ? 1 : 2);
    setLastAiNote('已悔棋，请重新落子。');
  };

  const handleHint = () => {
    if (winner || aiThinking || turn !== humanStone) return;
    const rec = computeProgramGomokuMove(board, humanStone, 'medium');
    setHintCell([rec.row, rec.col]);
    setLastAiNote(`战术提示：建议落子 ${coordToLabel(rec.row, rec.col)}。${rec.reason}`);
  };

  const lastMove = moves.length > 0 ? moves[moves.length - 1] : null;
  const winSet = new Set((winLine || []).map(([r, c]) => `${r},${c}`));
  const moveIndexMap = new Map<string, number>();
  moves.forEach((m, idx) => moveIndexMap.set(`${m.row},${m.col}`, idx + 1));

  const advantage =
    winner === humanStone
      ? 100
      : winner === aiStone
      ? 0
      : evaluateGomokuAdvantage(board, humanStone);

  const boardSizeStyle = {
    width: 'min(calc(100dvh - 140px), calc(100vw - 8px), 680px)',
    height: 'min(calc(100dvh - 140px), calc(100vw - 8px), 680px)',
  };

  return (
    <div className="relative h-full w-full overflow-hidden flex flex-col items-center justify-center px-1 sm:px-3 pt-12 pb-2 sm:py-2 bg-white">
      {/* Centered Game Column */}
      <div
        className="flex flex-col items-center gap-1.5 sm:gap-2"
        style={{ width: 'min(calc(100dvh - 140px), calc(100vw - 8px), 680px)' }}
      >
        {/* Compact Top HUD */}
        <div className="w-full rounded-xl bg-white border border-stone-200 px-2.5 sm:px-3 py-1.5 sm:py-2 shadow-sm space-y-1.5">
          <div className="flex items-center justify-between gap-1.5 sm:gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <GameAvatar
                id={turn === 1 ? 'gomoku_black' : 'gomoku_white'}
                className="w-7 h-7 sm:w-8 sm:h-8 ring-2 ring-amber-400 shadow-sm"
              />
              <span className="text-xs sm:text-sm font-semibold text-stone-800 truncate">
                {winner === 'draw'
                  ? '平局！棋盘已满'
                  : winner
                  ? `${winner === humanStone ? '恭喜你获胜！' : 'AI 获胜！'} (${
                      winner === 1 ? '黑棋' : '白棋'
                    }五连)`
                  : aiThinking
                  ? `${effectiveUseLLM ? '大模型' : '程序 AI'} 思考中...`
                  : turn === humanStone
                  ? `轮到你落子 (${humanStone === 1 ? '黑棋' : '白棋'})`
                  : '等待 AI 落子'}
              </span>
              {aiThinking && <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-600 shrink-0" />}
            </div>

            {/* Quick Action Buttons */}
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={handleHint}
                disabled={!!winner || aiThinking || turn !== humanStone}
                title="落子提示"
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-medium border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 disabled:opacity-40 transition-colors"
              >
                <Lightbulb className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">提示</span>
              </button>
              <button
                type="button"
                onClick={handleUndo}
                disabled={aiThinking || moves.length === 0}
                title="悔棋"
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-medium border border-stone-200 bg-white text-stone-700 hover:bg-stone-100 disabled:opacity-40 transition-colors"
              >
                <Undo2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">悔棋</span>
              </button>
              <button
                type="button"
                onClick={() => resetGame(humanStone)}
                title="重新开始"
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-medium border border-stone-200 bg-white text-stone-700 hover:bg-stone-100 transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">重开</span>
              </button>
              <button
                type="button"
                onClick={() => setShowConfig((v) => !v)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors ${
                  showConfig
                    ? 'border-amber-500 bg-amber-500 text-white'
                    : 'border-stone-300 bg-stone-900 text-white hover:bg-stone-800'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>{showConfig ? '隐藏配置' : '配置'}</span>
              </button>
            </div>
          </div>

          {/* Slim Advantage Bar */}
          <div className="flex items-center gap-2 text-[10px] text-stone-500">
            <span className="shrink-0">我方 {advantage}%</span>
            <div className="flex-1 h-1.5 rounded-full bg-stone-200 overflow-hidden flex">
              <div
                className="bg-emerald-500 transition-all duration-300"
                style={{ width: `${advantage}%` }}
              />
              <div
                className="bg-rose-400 transition-all duration-300"
                style={{ width: `${100 - advantage}%` }}
              />
            </div>
            <span className="shrink-0">第 {moves.length} 手 · AI {100 - advantage}%</span>
          </div>
        </div>

        {/* Centered 15x15 Wooden Board */}
        <div
          style={boardSizeStyle}
          className="wood-board rounded-xl sm:rounded-2xl p-1.5 sm:p-5 relative select-none border-2 sm:border-4 border-amber-900/35 shrink-0"
        >
          <div className="w-full h-full relative">
            <svg viewBox="0 0 15 15" className="w-full h-full block pointer-events-none">
              {Array.from({ length: BOARD_SIZE }).map((_, i) => (
                <g key={i}>
                  <line
                    x1={0.5}
                    y1={i + 0.5}
                    x2={14.5}
                    y2={i + 0.5}
                    stroke="#451a03"
                    strokeWidth={i === 0 || i === 14 ? 0.06 : 0.035}
                    strokeOpacity={0.75}
                  />
                  <line
                    x1={i + 0.5}
                    y1={0.5}
                    x2={i + 0.5}
                    y2={14.5}
                    stroke="#451a03"
                    strokeWidth={i === 0 || i === 14 ? 0.06 : 0.035}
                    strokeOpacity={0.75}
                  />
                </g>
              ))}
              {STAR_POINTS.map(([r, c]) => (
                <circle
                  key={`${r}-${c}`}
                  cx={c + 0.5}
                  cy={r + 0.5}
                  r={0.13}
                  fill="#451a03"
                  fillOpacity={0.85}
                />
              ))}
              {winLine && winLine.length >= 5 && (
                <line
                  x1={winLine[0][1] + 0.5}
                  y1={winLine[0][0] + 0.5}
                  x2={winLine[winLine.length - 1][1] + 0.5}
                  y2={winLine[winLine.length - 1][0] + 0.5}
                  stroke="#ef4444"
                  strokeWidth={0.14}
                  strokeLinecap="round"
                  strokeOpacity={0.85}
                />
              )}
            </svg>

            <div
              className="absolute inset-0 grid"
              style={{
                gridTemplateColumns: `repeat(${BOARD_SIZE}, minmax(0, 1fr))`,
                gridTemplateRows: `repeat(${BOARD_SIZE}, minmax(0, 1fr))`,
              }}
            >
              {board.map((row, r) =>
                row.map((cell, c) => {
                  const isLast = lastMove && lastMove.row === r && lastMove.col === c;
                  const isWinCell = winSet.has(`${r},${c}`);
                  const isHint = hintCell?.[0] === r && hintCell?.[1] === c && cell === 0;
                  const moveNum = moveIndexMap.get(`${r},${c}`);
                  const isHover =
                    !winner &&
                    !aiThinking &&
                    turn === humanStone &&
                    cell === 0 &&
                    hoverCell?.[0] === r &&
                    hoverCell?.[1] === c;

                  return (
                    <button
                      key={`${r}-${c}`}
                      type="button"
                      onClick={() => handleCellClick(r, c)}
                      onMouseEnter={() => setHoverCell([r, c])}
                      onMouseLeave={() => setHoverCell(null)}
                      className="relative flex items-center justify-center focus:outline-none cursor-pointer"
                      aria-label={`落子 ${coordToLabel(r, c)}`}
                    >
                      {cell !== 0 && (
                        <span
                          className={`w-[84%] h-[84%] rounded-full relative flex items-center justify-center transition-transform duration-150 ${
                            cell === 1
                              ? 'bg-gradient-to-br from-stone-700 via-stone-900 to-black shadow-[1px_2px_4px_rgba(0,0,0,0.55)]'
                              : 'bg-gradient-to-br from-white via-stone-50 to-stone-200 shadow-[1px_2px_4px_rgba(0,0,0,0.3)] border border-stone-300/60'
                          } ${isWinCell ? 'ring-2 ring-red-500 scale-105' : ''}`}
                        >
                          <span
                            className={`absolute top-[16%] left-[20%] w-[28%] h-[22%] rounded-full blur-[1px] pointer-events-none ${
                              cell === 1 ? 'bg-white/25' : 'bg-white/90'
                            }`}
                          />
                          {showNumbers && moveNum ? (
                            <span
                              className={`relative text-[8px] sm:text-[10px] font-mono font-bold leading-none ${
                                isLast
                                  ? 'text-amber-500'
                                  : cell === 1
                                  ? 'text-stone-200'
                                  : 'text-stone-800'
                              }`}
                            >
                              {moveNum}
                            </span>
                          ) : (
                            isLast && (
                              <span
                                className={`w-2 h-2 rounded-full ${
                                  cell === 1 ? 'bg-amber-400' : 'bg-rose-500'
                                }`}
                              />
                            )
                          )}
                        </span>
                      )}

                      {isHint && (
                        <span className="w-[74%] h-[74%] rounded-full border-2 border-emerald-500 bg-emerald-400/30 animate-pulse pointer-events-none" />
                      )}

                      {isHover && !isHint && (
                        <span
                          className={`w-[78%] h-[78%] rounded-full opacity-45 pointer-events-none ${
                            humanStone === 1 ? 'bg-stone-900' : 'bg-white'
                          }`}
                        />
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </div>

          <div
            className="hidden sm:grid text-[9px] font-mono text-amber-950/70 font-semibold px-5 absolute bottom-0.5 inset-x-0 text-center pointer-events-none"
            style={{ gridTemplateColumns: 'repeat(15, minmax(0, 1fr))' }}
          >
            {COL_LABELS.map((l) => (
              <span key={l}>{l}</span>
            ))}
          </div>
        </div>

        {/* Compact Bottom Commentary Bar */}
        <div className="w-full rounded-xl bg-white border border-stone-200 px-3 py-1.5 shadow-sm flex items-center gap-2 text-xs text-stone-600">
          {winner ? (
            <Trophy className="w-3.5 h-3.5 text-amber-500 shrink-0" />
          ) : effectiveUseLLM ? (
            <Sparkles className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
          ) : (
            <Cpu className="w-3.5 h-3.5 text-amber-600 shrink-0" />
          )}
          <span className="truncate flex-1">{warningMsg || lastAiNote}</span>
          {warningMsg && <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0" />}
        </div>
      </div>

      {/* Collapsible Slide-Over Configuration Drawer */}
      {showConfig && (
        <div
          className="fixed inset-0 z-40 flex justify-end bg-stone-900/15 backdrop-blur-[1px]"
          onClick={() => setShowConfig(false)}
        >
          <div
            className="w-80 max-w-[90vw] h-full bg-white border-l border-stone-200 shadow-2xl flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
          <div className="flex items-center justify-between px-4 py-3 border-b border-stone-200 bg-stone-50">
            <span className="text-sm font-semibold text-stone-900">五子棋配置与记录</span>
            <button
              type="button"
              onClick={() => setShowConfig(false)}
              className="p-1 rounded-lg text-stone-400 hover:text-stone-800 hover:bg-stone-200/70"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {/* AI Engine */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-medium text-stone-600">AI 对手引擎</label>
                <button
                  type="button"
                  onClick={onOpenLLMConfig}
                  className="inline-flex items-center gap-1 text-xs text-amber-600 hover:text-amber-700 font-medium"
                >
                  <Settings2 className="w-3 h-3" />
                  大模型设置
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setAiEngineMode('program')}
                  className={`flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-medium border transition-colors ${
                    !effectiveUseLLM
                      ? 'border-amber-500 bg-amber-50 text-amber-800'
                      : 'border-stone-200 bg-white text-stone-600 hover:bg-stone-50'
                  }`}
                >
                  <Cpu className="w-3.5 h-3.5" />
                  程序 AI
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!llmAvailable) onOpenLLMConfig();
                    else setAiEngineMode('llm');
                  }}
                  className={`flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-medium border transition-colors ${
                    effectiveUseLLM
                      ? 'border-emerald-500 bg-emerald-50 text-emerald-800'
                      : 'border-stone-200 bg-white text-stone-600 hover:bg-stone-50'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  {llmAvailable ? '大模型 AI' : '去配置'}
                </button>
              </div>
            </div>

            {/* Difficulty */}
            <div>
              <label className="block text-xs font-medium text-stone-600 mb-1.5">
                程序算法难度 {effectiveUseLLM && <span className="text-stone-400">(兼作回退)</span>}
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    ['easy', '入门'],
                    ['medium', '进阶'],
                    ['hard', '大师'],
                  ] as const
                ).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setDifficulty(val)}
                    className={`py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                      difficulty === val
                        ? 'border-amber-500 bg-amber-50 text-amber-800'
                        : 'border-stone-200 bg-white text-stone-600 hover:bg-stone-50'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {/* Side */}
            <div>
              <label className="block text-xs font-medium text-stone-600 mb-1.5">执棋先手</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => resetGame(1)}
                  className={`py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                    humanStone === 1
                      ? 'border-amber-500 bg-amber-50 text-amber-800'
                      : 'border-stone-200 bg-white text-stone-600 hover:bg-stone-50'
                  }`}
                >
                  我执黑先手
                </button>
                <button
                  type="button"
                  onClick={() => resetGame(2)}
                  className={`py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                    humanStone === 2
                      ? 'border-amber-500 bg-amber-50 text-amber-800'
                      : 'border-stone-200 bg-white text-stone-600 hover:bg-stone-50'
                  }`}
                >
                  我执白后手
                </button>
              </div>
            </div>

            {/* Show Move Numbers */}
            <button
              type="button"
              onClick={() => setShowNumbers((v) => !v)}
              className={`w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-medium border transition-colors ${
                showNumbers
                  ? 'border-amber-500 bg-amber-50 text-amber-800'
                  : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-50'
              }`}
            >
              <Hash className="w-3.5 h-3.5" />
              {showNumbers ? '当前已显示棋子手数（点击隐藏）' : '在棋子上显示落子手数'}
            </button>

            {/* Move History */}
            <div className="pt-2 border-t border-stone-200">
              <div className="text-xs font-semibold text-stone-700 mb-2">
                落子记录 ({moves.length})
              </div>
              {moves.length === 0 ? (
                <p className="text-xs text-stone-400">暂无落子记录</p>
              ) : (
                <div className="grid grid-cols-2 gap-1.5">
                  {moves.map((m, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-stone-50 border border-stone-200/70 text-xs"
                    >
                      <span className="text-stone-400">#{idx + 1}</span>
                      <span className="font-mono font-medium text-stone-800">
                        {m.stone === 1 ? '黑' : '白'} {coordToLabel(m.row, m.col)}
                      </span>
                      {m.byLLM && (
                        <span className="text-[10px] px-1 rounded bg-emerald-100 text-emerald-700">
                          LLM
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
        </div>
      )}
    </div>
  );
};
