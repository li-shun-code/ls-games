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
import { recordGameOutcome } from '../../services/stats';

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

  // Play win/lose sound & record stats once per game
  useEffect(() => {
    if (!winner || recordedWinRef.current) return;
    recordedWinRef.current = true;
    if (winner === 'draw') {
      recordGameOutcome('gomoku', 'draw');
    } else if (winner === humanStone) {
      sound.playWin();
      recordGameOutcome('gomoku', 'win');
    } else {
      sound.playLose();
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

  // Trigger AI move when it's AI's turn
  useEffect(() => {
    if (winner || turn !== aiStone) return;

    const currentGameId = gameIdRef.current;
    let cancelled = false;

    const runAI = async () => {
      setAiThinking(true);
      setWarningMsg(null);

      if (!effectiveUseLLM) {
        await new Promise((r) => setTimeout(r, 220));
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

        if (result.warning) {
          setWarningMsg(result.warning);
        }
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
    setLastAiNote(`💡 战术提示：建议落子 ${coordToLabel(rec.row, rec.col)}。${rec.reason}`);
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

  return (
    <div className="max-w-7xl mx-auto px-4 py-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Board */}
        <div className="lg:col-span-8 flex flex-col items-center">
          {/* Status & Advantage Strip */}
          <div className="w-full max-w-[620px] mb-3 rounded-xl bg-stone-900/90 border border-stone-800 px-4 py-2.5 space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <span
                  className={`w-3.5 h-3.5 rounded-full shadow-inner ${
                    turn === 1
                      ? 'bg-stone-950 ring-2 ring-amber-400/80'
                      : 'bg-stone-100 ring-2 ring-amber-400/80'
                  }`}
                />
                <span className="text-sm font-medium text-stone-100">
                  {winner === 'draw'
                    ? '平局！棋盘已满'
                    : winner
                    ? `${winner === humanStone ? '恭喜你获胜！' : 'AI 获胜！'} (${
                        winner === 1 ? '黑棋' : '白棋'
                      }五连)`
                    : aiThinking
                    ? `${effectiveUseLLM ? '大模型' : '程序 AI'} 正在思考...`
                    : turn === humanStone
                    ? `轮到你落子 (${humanStone === 1 ? '黑棋' : '白棋'})`
                    : '等待 AI 落子'}
                </span>
              </div>
              <div className="flex items-center gap-2 text-xs text-stone-400">
                {aiThinking && <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-400" />}
                <span>第 {moves.length} 手</span>
              </div>
            </div>

            {/* Live Advantage Bar */}
            <div className="flex items-center gap-2 text-[11px] text-stone-400">
              <span className="shrink-0">我方 {advantage}%</span>
              <div className="flex-1 h-1.5 rounded-full bg-stone-800 overflow-hidden flex">
                <div
                  className="bg-gradient-to-r from-emerald-500 to-amber-400 transition-all duration-300"
                  style={{ width: `${advantage}%` }}
                />
                <div
                  className="bg-rose-500/80 transition-all duration-300"
                  style={{ width: `${100 - advantage}%` }}
                />
              </div>
              <span className="shrink-0">AI {100 - advantage}%</span>
            </div>
          </div>

          {/* Wooden 15x15 Board */}
          <div className="w-full max-w-[620px] aspect-square wood-board rounded-2xl p-4 sm:p-6 relative select-none border-4 border-amber-950/70">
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
                    stroke="#f59e0b"
                    strokeWidth={0.14}
                    strokeLinecap="round"
                    strokeOpacity={0.85}
                  />
                )}
              </svg>

              {/* Interactive Cell Grid Overlay */}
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
                                ? 'bg-gradient-to-br from-stone-700 via-stone-900 to-black shadow-[2px_3px_5px_rgba(0,0,0,0.65)]'
                                : 'bg-gradient-to-br from-white via-stone-100 to-stone-300 shadow-[2px_3px_5px_rgba(0,0,0,0.4)]'
                            } ${isWinCell ? 'ring-2 ring-amber-400 scale-105' : ''}`}
                          >
                            <span
                              className={`absolute top-[16%] left-[20%] w-[28%] h-[22%] rounded-full blur-[1px] pointer-events-none ${
                                cell === 1 ? 'bg-white/25' : 'bg-white/85'
                              }`}
                            />
                            {showNumbers && moveNum ? (
                              <span
                                className={`relative text-[9px] sm:text-[11px] font-mono font-bold leading-none ${
                                  isLast
                                    ? 'text-amber-400'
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
                          <span className="w-[74%] h-[74%] rounded-full border-2 border-emerald-400 bg-emerald-400/25 animate-pulse pointer-events-none" />
                        )}

                        {isHover && !isHint && (
                          <span
                            className={`w-[78%] h-[78%] rounded-full opacity-45 pointer-events-none ${
                              humanStone === 1 ? 'bg-stone-950' : 'bg-white'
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
              className="hidden sm:grid text-[10px] font-mono text-amber-950/75 font-semibold px-6 absolute bottom-1 inset-x-0 text-center pointer-events-none"
              style={{ gridTemplateColumns: 'repeat(15, minmax(0, 1fr))' }}
            >
              {COL_LABELS.map((l) => (
                <span key={l}>{l}</span>
              ))}
            </div>
          </div>
        </div>

        {/* Right: Controls & Commentary */}
        <div className="lg:col-span-4 space-y-4">
          <div className="rounded-2xl border border-stone-800 bg-stone-900/80 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-stone-100">对局设置</h3>
              <button
                onClick={onOpenLLMConfig}
                className="inline-flex items-center gap-1 text-xs text-amber-400 hover:text-amber-300"
              >
                <Settings2 className="w-3.5 h-3.5" />
                配置大模型
              </button>
            </div>

            <div>
              <label className="block text-xs text-stone-400 mb-1.5">AI 对手引擎</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setAiEngineMode('program')}
                  className={`flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border transition-colors ${
                    !effectiveUseLLM
                      ? 'border-amber-500 bg-amber-500/15 text-amber-200'
                      : 'border-stone-700 bg-stone-800/60 text-stone-400 hover:text-stone-200'
                  }`}
                >
                  <Cpu className="w-3.5 h-3.5" />
                  内置程序 AI
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!llmAvailable) onOpenLLMConfig();
                    else setAiEngineMode('llm');
                  }}
                  className={`flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border transition-colors ${
                    effectiveUseLLM
                      ? 'border-emerald-500 bg-emerald-500/15 text-emerald-200'
                      : 'border-stone-700 bg-stone-800/60 text-stone-400 hover:text-stone-200'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  {llmAvailable ? '大模型 AI' : '配置大模型'}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs text-stone-400 mb-1.5">
                程序算法难度 {effectiveUseLLM && <span className="text-stone-500">(兼作回退)</span>}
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
                        ? 'border-amber-500/80 bg-amber-500/15 text-amber-200'
                        : 'border-stone-700/80 bg-stone-800/50 text-stone-400 hover:text-stone-200'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs text-stone-400 mb-1.5">执棋先手</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => resetGame(1)}
                  className={`py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                    humanStone === 1
                      ? 'border-amber-500/80 bg-amber-500/15 text-amber-200'
                      : 'border-stone-700/80 bg-stone-800/50 text-stone-400 hover:text-stone-200'
                  }`}
                >
                  我执黑先手
                </button>
                <button
                  type="button"
                  onClick={() => resetGame(2)}
                  className={`py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                    humanStone === 2
                      ? 'border-amber-500/80 bg-amber-500/15 text-amber-200'
                      : 'border-stone-700/80 bg-stone-800/50 text-stone-400 hover:text-stone-200'
                  }`}
                >
                  我执白后手
                </button>
              </div>
            </div>

            {/* Auxiliary tools */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleHint}
                disabled={!!winner || aiThinking || turn !== humanStone}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border border-emerald-700/60 bg-emerald-950/35 text-emerald-200 hover:bg-emerald-900/50 disabled:opacity-40 transition-colors"
              >
                <Lightbulb className="w-3.5 h-3.5" />
                落子提示
              </button>
              <button
                type="button"
                onClick={() => setShowNumbers((v) => !v)}
                className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border transition-colors ${
                  showNumbers
                    ? 'border-amber-500/70 bg-amber-500/15 text-amber-200'
                    : 'border-stone-700 bg-stone-800 text-stone-300 hover:bg-stone-700'
                }`}
              >
                <Hash className="w-3.5 h-3.5" />
                {showNumbers ? '隐藏手数' : '显示手数'}
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={handleUndo}
                disabled={aiThinking || moves.length === 0}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border border-stone-700 bg-stone-800 text-stone-200 hover:bg-stone-700 disabled:opacity-40 transition-colors"
              >
                <Undo2 className="w-3.5 h-3.5" />
                悔棋
              </button>
              <button
                type="button"
                onClick={() => resetGame(humanStone)}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-amber-500 text-stone-950 hover:bg-amber-400 transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                重新开始
              </button>
            </div>
          </div>

          <div className="rounded-2xl border border-stone-800 bg-stone-900/80 p-5 space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-stone-300">
              {winner ? (
                <Trophy className="w-4 h-4 text-amber-400" />
              ) : effectiveUseLLM ? (
                <Sparkles className="w-4 h-4 text-emerald-400" />
              ) : (
                <Cpu className="w-4 h-4 text-amber-400" />
              )}
              AI 思路解说
            </div>
            <p className="text-sm text-stone-300 leading-relaxed">{lastAiNote}</p>
            {warningMsg && (
              <div className="flex items-start gap-2 p-2.5 rounded-lg bg-amber-950/50 border border-amber-700/50 text-xs text-amber-200">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
                <span>{warningMsg}</span>
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-stone-800 bg-stone-900/80 p-5">
            <div className="text-xs font-semibold text-stone-300 mb-3">
              落子记录 ({moves.length})
            </div>
            {moves.length === 0 ? (
              <p className="text-xs text-stone-500">暂无落子记录</p>
            ) : (
              <div className="max-h-48 overflow-y-auto grid grid-cols-2 gap-1.5 pr-1">
                {moves.map((m, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-stone-800/60 text-xs"
                  >
                    <span className="text-stone-400">#{idx + 1}</span>
                    <span className="font-mono font-medium text-stone-200">
                      {m.stone === 1 ? '黑' : '白'} {coordToLabel(m.row, m.col)}
                    </span>
                    {m.byLLM && (
                      <span className="text-[10px] px-1 rounded bg-emerald-500/20 text-emerald-300">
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
  );
};
