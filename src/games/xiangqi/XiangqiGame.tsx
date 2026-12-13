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
  Flame,
  Lightbulb,
  BookOpen,
} from 'lucide-react';
import {
  COLS,
  PIECE_LABELS,
  Piece,
  PieceType,
  ROWS,
  Side,
  XiangqiBoard,
  XiangqiMove,
  cloneXiangqiBoard,
  createInitialBoard,
  formatXiangqiNotation,
  getAllLegalMoves,
  getLegalMovesForPiece,
  isInCheck,
} from './engine';
import {
  XiangqiDifficulty,
  computeProgramXiangqiMove,
  computeXiangqiMove,
} from './ai';
import { XIANGQI_PUZZLES, XiangqiPuzzle } from './puzzles';
import { LLMConfig, isLLMReady } from '../../services/llm';
import { sound } from '../../services/sound';
import { recordGameOutcome } from '../../services/stats';

interface XiangqiGameProps {
  llmConfig: LLMConfig;
  onOpenLLMConfig: () => void;
  onStatsUpdated?: () => void;
}

// Traditional cannon & soldier crosshair positions
const CROSSHAIR_POINTS: [number, number][] = [
  [2, 1],
  [2, 7],
  [3, 0],
  [3, 2],
  [3, 4],
  [3, 6],
  [3, 8],
  [6, 0],
  [6, 2],
  [6, 4],
  [6, 6],
  [6, 8],
  [7, 1],
  [7, 7],
];

const MATERIAL_VAL: Record<PieceType, number> = {
  k: 0,
  r: 9,
  c: 4.5,
  h: 4,
  a: 2,
  e: 2,
  p: 1,
};

function renderCrosshair(r: number, c: number) {
  const cx = c + 0.5;
  const cy = r + 0.5;
  const g = 0.08;
  const len = 0.16;
  const segs: string[] = [];

  // Left half (if not col 0)
  if (c > 0) {
    segs.push(`M ${cx - g - len} ${cy - g} L ${cx - g} ${cy - g} L ${cx - g} ${cy - g - len}`);
    segs.push(`M ${cx - g - len} ${cy + g} L ${cx - g} ${cy + g} L ${cx - g} ${cy + g + len}`);
  }
  // Right half (if not col 8)
  if (c < 8) {
    segs.push(`M ${cx + g + len} ${cy - g} L ${cx + g} ${cy - g} L ${cx + g} ${cy - g - len}`);
    segs.push(`M ${cx + g + len} ${cy + g} L ${cx + g} ${cy + g} L ${cx + g} ${cy + g + len}`);
  }

  return (
    <path
      key={`ch-${r}-${c}`}
      d={segs.join(' ')}
      fill="none"
      stroke="#5c2d0c"
      strokeWidth={0.032}
      strokeOpacity={0.7}
    />
  );
}

export const XiangqiGame: React.FC<XiangqiGameProps> = ({
  llmConfig,
  onOpenLLMConfig,
  onStatsUpdated,
}) => {
  const [activePuzzle, setActivePuzzle] = useState<XiangqiPuzzle | null>(null);
  const [initialBoard, setInitialBoard] = useState<XiangqiBoard>(() => createInitialBoard());
  const [board, setBoard] = useState<XiangqiBoard>(() => createInitialBoard());
  const [humanSide, setHumanSide] = useState<Side>('r');
  const [turn, setTurn] = useState<Side>('r');
  const [selected, setSelected] = useState<{ r: number; c: number } | null>(null);
  const [legalTargets, setLegalTargets] = useState<{ toRow: number; toCol: number }[]>([]);
  const [history, setHistory] = useState<XiangqiMove[]>([]);
  const [winner, setWinner] = useState<Side | null>(null);
  const [inCheckSide, setInCheckSide] = useState<Side | null>(null);
  const [difficulty, setDifficulty] = useState<XiangqiDifficulty>('medium');
  const [aiEngineMode, setAiEngineMode] = useState<'program' | 'llm'>(() =>
    isLLMReady(llmConfig) ? 'llm' : 'program'
  );
  const [aiThinking, setAiThinking] = useState(false);
  const [lastAiNote, setLastAiNote] = useState<string>('红先黑后，点击己方棋子查看合法落点。');
  const [warningMsg, setWarningMsg] = useState<string | null>(null);
  const [hintMove, setHintMove] = useState<{
    fromRow: number;
    fromCol: number;
    toRow: number;
    toCol: number;
  } | null>(null);

  const gameIdRef = useRef(0);
  const recordedWinRef = useRef(false);
  const aiSide: Side = humanSide === 'r' ? 'b' : 'r';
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
    if (winner === humanSide) {
      sound.playWin();
      recordGameOutcome('xiangqi', 'win');
    } else {
      sound.playLose();
      recordGameOutcome('xiangqi', 'loss');
    }
    onStatsUpdated?.();
  }, [winner, humanSide, onStatsUpdated]);

  const startBoard = useCallback(
    (startB: XiangqiBoard, newHumanSide: Side, puzzle: XiangqiPuzzle | null) => {
      gameIdRef.current += 1;
      recordedWinRef.current = false;
      const copy = cloneXiangqiBoard(startB);
      setActivePuzzle(puzzle);
      setInitialBoard(cloneXiangqiBoard(copy));
      setBoard(copy);
      setHumanSide(newHumanSide);
      setTurn('r');
      setSelected(null);
      setLegalTargets([]);
      setHistory([]);
      setWinner(null);
      setInCheckSide(null);
      setAiThinking(false);
      setWarningMsg(null);
      setHintMove(null);
      setLastAiNote(
        puzzle
          ? `${puzzle.name}：${puzzle.description}`
          : newHumanSide === 'r'
          ? '新对局开始，您执红棋先行。'
          : '新对局开始，AI 执红棋先行...'
      );
    },
    []
  );

  const resetGame = useCallback(
    (newHumanSide: Side = humanSide) => {
      if (activePuzzle) {
        startBoard(activePuzzle.board, 'r', activePuzzle);
      } else {
        startBoard(createInitialBoard(), newHumanSide, null);
      }
    },
    [humanSide, activePuzzle, startBoard]
  );

  const executeMove = useCallback((move: XiangqiMove) => {
    setHintMove(null);
    setBoard((prev) => {
      const next = cloneXiangqiBoard(prev);
      const captured = next[move.toRow][move.toCol];
      next[move.toRow][move.toCol] = move.piece;
      next[move.fromRow][move.fromCol] = null;

      const nextTurn: Side = move.piece.side === 'r' ? 'b' : 'r';
      const check = isInCheck(next, nextTurn);
      setInCheckSide(check ? nextTurn : null);

      if (check) {
        sound.playCheck();
      } else if (captured) {
        sound.playCapture();
      } else {
        sound.playPieceMove();
      }

      const nextLegal = getAllLegalMoves(next, nextTurn);
      if (nextLegal.length === 0) {
        setWinner(move.piece.side);
      } else {
        setTurn(nextTurn);
      }
      return next;
    });

    const notation = move.notation || formatXiangqiNotation(move);
    setHistory((prev) => [...prev, { ...move, notation }]);
    setSelected(null);
    setLegalTargets([]);
  }, []);

  // AI Turn trigger
  useEffect(() => {
    if (winner || turn !== aiSide) return;

    const currentGameId = gameIdRef.current;
    let cancelled = false;

    const runAI = async () => {
      setAiThinking(true);
      setWarningMsg(null);

      if (!effectiveUseLLM) {
        await new Promise((r) => setTimeout(r, 260));
      }
      if (cancelled || gameIdRef.current !== currentGameId) return;

      try {
        const notations = history.map((m) => m.notation || formatXiangqiNotation(m));
        const res = await computeXiangqiMove(
          board,
          aiSide,
          difficulty,
          effectiveUseLLM,
          llmConfig,
          notations
        );
        if (cancelled || gameIdRef.current !== currentGameId) return;
        if (!res) {
          setWinner(humanSide);
          return;
        }
        if (res.warning) setWarningMsg(res.warning);
        setLastAiNote(res.reason);
        executeMove({ ...res.move, reason: res.reason, byLLM: res.byLLM });
      } catch (err: unknown) {
        if (cancelled || gameIdRef.current !== currentGameId) return;
        setWarningMsg(err instanceof Error ? err.message : 'AI 走棋失败');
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
  }, [
    turn,
    aiSide,
    humanSide,
    winner,
    board,
    difficulty,
    effectiveUseLLM,
    llmConfig,
    history,
    executeMove,
  ]);

  const handleCellClick = (r: number, c: number) => {
    if (winner || aiThinking || turn !== humanSide) return;

    const clickedPiece = board[r][c];

    if (selected && legalTargets.some((t) => t.toRow === r && t.toCol === c)) {
      const piece = board[selected.r][selected.c];
      if (piece) {
        setWarningMsg(null);
        executeMove({
          fromRow: selected.r,
          fromCol: selected.c,
          toRow: r,
          toCol: c,
          piece,
          captured: clickedPiece,
        });
      }
      return;
    }

    if (clickedPiece && clickedPiece.side === humanSide) {
      setSelected({ r, c });
      setLegalTargets(getLegalMovesForPiece(cloneXiangqiBoard(board), r, c));
    } else {
      setSelected(null);
      setLegalTargets([]);
    }
  };

  const handleUndo = () => {
    if (aiThinking || history.length === 0) return;
    gameIdRef.current += 1;
    recordedWinRef.current = false;
    const stepsToPop =
      history.length >= 2 && history[history.length - 1].piece.side === aiSide ? 2 : 1;
    const remaining = history.slice(0, history.length - stepsToPop);

    const rebuilt = cloneXiangqiBoard(initialBoard);
    for (const m of remaining) {
      rebuilt[m.toRow][m.toCol] = m.piece;
      rebuilt[m.fromRow][m.fromCol] = null;
    }
    const nextTurn: Side = remaining.length % 2 === 0 ? 'r' : 'b';
    setBoard(rebuilt);
    setHistory(remaining);
    setTurn(nextTurn);
    setWinner(null);
    setSelected(null);
    setLegalTargets([]);
    setHintMove(null);
    setInCheckSide(isInCheck(rebuilt, nextTurn) ? nextTurn : null);
    setLastAiNote('已悔棋，请重新走子。');
  };

  const handleHint = () => {
    if (winner || aiThinking || turn !== humanSide) return;
    const rec = computeProgramXiangqiMove(board, humanSide, 'medium');
    if (!rec) return;
    setHintMove({
      fromRow: rec.move.fromRow,
      fromCol: rec.move.fromCol,
      toRow: rec.move.toRow,
      toCol: rec.move.toCol,
    });
    setLastAiNote(`💡 招法提示：建议走「${rec.move.notation}」。`);
  };

  const lastMove = history.length > 0 ? history[history.length - 1] : null;
  const legalSet = new Set(legalTargets.map((t) => `${t.toRow},${t.toCol}`));

  // Captured pieces & material calculation
  const capturedByRed: Piece[] = [];
  const capturedByBlack: Piece[] = [];
  history.forEach((m) => {
    if (m.captured) {
      if (m.piece.side === 'r') capturedByRed.push(m.captured);
      else capturedByBlack.push(m.captured);
    }
  });

  let redMat = 0;
  let blackMat = 0;
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const p = board[r][c];
      if (!p) continue;
      if (p.side === 'r') redMat += MATERIAL_VAL[p.type];
      else blackMat += MATERIAL_VAL[p.type];
    }
  }
  const matDiff = Math.round((redMat - blackMat) * 10) / 10;

  const displayRows =
    humanSide === 'r' ? [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] : [9, 8, 7, 6, 5, 4, 3, 2, 1, 0];
  const displayCols =
    humanSide === 'r' ? [0, 1, 2, 3, 4, 5, 6, 7, 8] : [8, 7, 6, 5, 4, 3, 2, 1, 0];

  return (
    <div className="max-w-7xl mx-auto px-4 py-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Xiangqi Board */}
        <div className="lg:col-span-8 flex flex-col items-center">
          {/* Status Header */}
          <div className="w-full max-w-[560px] mb-3 rounded-xl bg-stone-900/90 border border-stone-800 px-4 py-2.5 space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <span
                  className={`w-3.5 h-3.5 rounded-full ${
                    turn === 'r'
                      ? 'bg-red-600 ring-2 ring-red-400/60'
                      : 'bg-stone-900 ring-2 ring-stone-400/70'
                  }`}
                />
                <span className="text-sm font-medium text-stone-100">
                  {winner
                    ? `${winner === humanSide ? '绝杀获胜！' : 'AI 绝杀获胜！'} (${
                        winner === 'r' ? '红方胜' : '黑方胜'
                      })`
                    : aiThinking
                    ? `${effectiveUseLLM ? '大模型' : '程序 AI'} 思考招法中...`
                    : turn === humanSide
                    ? `轮到你走棋 (${humanSide === 'r' ? '红方' : '黑方'})`
                    : '等待 AI 走棋'}
                </span>
                {inCheckSide && !winner && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-bold bg-rose-600/25 text-rose-300 border border-rose-500/40 animate-pulse">
                    <Flame className="w-3 h-3" />
                    将军！
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2 text-xs text-stone-400">
                {aiThinking && <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-400" />}
                <span>第 {Math.ceil(history.length / 2)} 回合</span>
              </div>
            </div>

            {/* Captured Pieces & Material Bar */}
            <div className="flex items-center justify-between text-[11px] text-stone-400 pt-1 border-t border-stone-800/80">
              <div className="flex items-center gap-1.5 min-w-0 truncate">
                <span className="text-red-400 font-medium shrink-0">红吃:</span>
                <span className="truncate font-serif text-stone-300">
                  {capturedByRed.length > 0
                    ? capturedByRed.map((p) => PIECE_LABELS[p.side][p.type]).join('')
                    : '无'}
                </span>
              </div>
              <span
                className={`px-2 py-0.5 rounded text-[10px] font-semibold shrink-0 mx-2 ${
                  matDiff > 0
                    ? 'bg-red-500/15 text-red-300'
                    : matDiff < 0
                    ? 'bg-stone-700 text-stone-200'
                    : 'bg-stone-800 text-stone-400'
                }`}
              >
                {matDiff > 0 ? `红优 +${matDiff}` : matDiff < 0 ? `黑优 +${Math.abs(matDiff)}` : '子力均势'}
              </span>
              <div className="flex items-center gap-1.5 min-w-0 truncate">
                <span className="text-stone-300 font-medium shrink-0">黑吃:</span>
                <span className="truncate font-serif text-red-300/90">
                  {capturedByBlack.length > 0
                    ? capturedByBlack.map((p) => PIECE_LABELS[p.side][p.type]).join('')
                    : '无'}
                </span>
              </div>
            </div>
          </div>

          {/* Traditional Wooden Xiangqi Board */}
          <div className="w-full max-w-[560px] aspect-[9/10] xiangqi-board-bg rounded-2xl p-3 sm:p-5 relative select-none border-4 border-amber-950/75">
            <div className="w-full h-full relative">
              <svg viewBox="0 0 9 10" className="w-full h-full block pointer-events-none">
                <rect
                  x="0.4"
                  y="0.4"
                  width="8.2"
                  height="9.2"
                  fill="none"
                  stroke="#5c2d0c"
                  strokeWidth="0.06"
                />
                {Array.from({ length: ROWS }).map((_, r) => (
                  <line
                    key={`h-${r}`}
                    x1={0.5}
                    y1={r + 0.5}
                    x2={8.5}
                    y2={r + 0.5}
                    stroke="#5c2d0c"
                    strokeWidth={0.035}
                  />
                ))}
                {Array.from({ length: COLS }).map((_, c) =>
                  c === 0 || c === 8 ? (
                    <line
                      key={`v-${c}`}
                      x1={c + 0.5}
                      y1={0.5}
                      x2={c + 0.5}
                      y2={9.5}
                      stroke="#5c2d0c"
                      strokeWidth={0.035}
                    />
                  ) : (
                    <g key={`v-${c}`}>
                      <line
                        x1={c + 0.5}
                        y1={0.5}
                        x2={c + 0.5}
                        y2={4.5}
                        stroke="#5c2d0c"
                        strokeWidth={0.035}
                      />
                      <line
                        x1={c + 0.5}
                        y1={5.5}
                        x2={c + 0.5}
                        y2={9.5}
                        stroke="#5c2d0c"
                        strokeWidth={0.035}
                      />
                    </g>
                  )
                )}
                {/* Palace diagonals */}
                <line x1={3.5} y1={0.5} x2={5.5} y2={2.5} stroke="#5c2d0c" strokeWidth={0.035} />
                <line x1={5.5} y1={0.5} x2={3.5} y2={2.5} stroke="#5c2d0c" strokeWidth={0.035} />
                <line x1={3.5} y1={7.5} x2={5.5} y2={9.5} stroke="#5c2d0c" strokeWidth={0.035} />
                <line x1={5.5} y1={7.5} x2={3.5} y2={9.5} stroke="#5c2d0c" strokeWidth={0.035} />

                {/* Traditional Cannon & Pawn Crosshair Stars */}
                {CROSSHAIR_POINTS.map(([r, c]) => renderCrosshair(r, c))}

                <text
                  x="2.3"
                  y="5.18"
                  textAnchor="middle"
                  fill="#5c2d0c"
                  fillOpacity="0.72"
                  fontSize="0.52"
                  fontFamily="serif"
                  fontWeight="600"
                >
                  楚 河
                </text>
                <text
                  x="6.7"
                  y="5.18"
                  textAnchor="middle"
                  fill="#5c2d0c"
                  fillOpacity="0.72"
                  fontSize="0.52"
                  fontFamily="serif"
                  fontWeight="600"
                >
                  汉 界
                </text>
              </svg>

              {/* Interactive 10x9 Grid */}
              <div
                className="absolute inset-0 grid"
                style={{
                  gridTemplateColumns: 'repeat(9, minmax(0, 1fr))',
                  gridTemplateRows: 'repeat(10, minmax(0, 1fr))',
                }}
              >
                {displayRows.map((r) =>
                  displayCols.map((c) => {
                    const piece = board[r][c];
                    const isSelected = selected?.r === r && selected?.c === c;
                    const isLegal = legalSet.has(`${r},${c}`);
                    const isLastFrom = lastMove && lastMove.fromRow === r && lastMove.fromCol === c;
                    const isLastTo = lastMove && lastMove.toRow === r && lastMove.toCol === c;
                    const isHintFrom = hintMove && hintMove.fromRow === r && hintMove.fromCol === c;
                    const isHintTo = hintMove && hintMove.toRow === r && hintMove.toCol === c;

                    return (
                      <button
                        key={`${r}-${c}`}
                        type="button"
                        onClick={() => handleCellClick(r, c)}
                        className="relative flex items-center justify-center focus:outline-none cursor-pointer"
                      >
                        {isLastFrom && !piece && (
                          <span className="w-3 h-3 rounded-full border-2 border-amber-700/70 bg-amber-400/40" />
                        )}

                        {isLegal && !piece && (
                          <span className="w-3.5 h-3.5 rounded-full bg-emerald-600/80 ring-2 ring-emerald-200/80 shadow" />
                        )}

                        {isHintTo && !piece && (
                          <span className="w-5 h-5 rounded-full border-2 border-emerald-400 bg-emerald-400/35 animate-pulse" />
                        )}

                        {piece && (
                          <div
                            className={`w-[88%] h-[88%] rounded-full flex items-center justify-center font-serif font-bold text-lg sm:text-2xl select-none transition-all duration-150 relative ${
                              piece.side === 'r'
                                ? 'text-red-700 bg-gradient-to-br from-[#fdf5e6] via-[#f4dfb6] to-[#d9b37c] border-2 border-red-800/80'
                                : 'text-stone-900 bg-gradient-to-br from-[#f8f5ef] via-[#e7dcc8] to-[#cbb794] border-2 border-stone-800/85'
                            } ${
                              isSelected
                                ? 'scale-110 -translate-y-0.5 ring-4 ring-amber-400 shadow-[0_8px_16px_rgba(0,0,0,0.5)] z-10'
                                : 'shadow-[1px_3px_5px_rgba(0,0,0,0.45)]'
                            } ${isLastTo ? 'ring-2 ring-amber-500' : ''} ${
                              isLegal ? 'ring-4 ring-rose-500/90' : ''
                            } ${isHintFrom || isHintTo ? 'ring-4 ring-emerald-400 animate-pulse' : ''}`}
                          >
                            <span
                              className={`absolute inset-[3px] rounded-full border pointer-events-none ${
                                piece.side === 'r' ? 'border-red-700/35' : 'border-stone-800/35'
                              }`}
                            />
                            <span className="relative leading-none">
                              {PIECE_LABELS[piece.side][piece.type]}
                            </span>
                          </div>
                        )}
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Right: Controls & Puzzles */}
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

            {!activePuzzle && (
              <div>
                <label className="block text-xs text-stone-400 mb-1.5">执红 / 执黑</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => startBoard(createInitialBoard(), 'r', null)}
                    className={`py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                      humanSide === 'r'
                        ? 'border-red-500/80 bg-red-500/15 text-red-200'
                        : 'border-stone-700/80 bg-stone-800/50 text-stone-400 hover:text-stone-200'
                    }`}
                  >
                    我执红先手
                  </button>
                  <button
                    type="button"
                    onClick={() => startBoard(createInitialBoard(), 'b', null)}
                    className={`py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                      humanSide === 'b'
                        ? 'border-amber-500/80 bg-amber-500/15 text-amber-200'
                        : 'border-stone-700/80 bg-stone-800/50 text-stone-400 hover:text-stone-200'
                    }`}
                  >
                    我执黑后手
                  </button>
                </div>
              </div>
            )}

            {/* Mode & Endgame Puzzles */}
            <div>
              <label className="flex items-center gap-1.5 text-xs text-stone-400 mb-1.5">
                <BookOpen className="w-3.5 h-3.5 text-amber-400" />
                标准对局 / 经典残局挑战
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => startBoard(createInitialBoard(), humanSide, null)}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-medium border text-left transition-colors ${
                    !activePuzzle
                      ? 'border-amber-500/80 bg-amber-500/15 text-amber-200'
                      : 'border-stone-700/80 bg-stone-800/50 text-stone-400 hover:text-stone-200'
                  }`}
                >
                  标准满盘对弈
                </button>
                {XIANGQI_PUZZLES.map((pz) => (
                  <button
                    key={pz.id}
                    type="button"
                    onClick={() => startBoard(pz.board, 'r', pz)}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-medium border text-left truncate transition-colors ${
                      activePuzzle?.id === pz.id
                        ? 'border-amber-500/80 bg-amber-500/15 text-amber-200'
                        : 'border-stone-700/80 bg-stone-800/50 text-stone-400 hover:text-stone-200'
                    }`}
                  >
                    {pz.name.replace(/^残局. · /, '')}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 pt-1">
              <button
                type="button"
                onClick={handleHint}
                disabled={!!winner || aiThinking || turn !== humanSide}
                className="inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-lg text-xs font-medium border border-emerald-700/60 bg-emerald-950/35 text-emerald-200 hover:bg-emerald-900/50 disabled:opacity-40 transition-colors"
              >
                <Lightbulb className="w-3.5 h-3.5" />
                提示
              </button>
              <button
                type="button"
                onClick={handleUndo}
                disabled={aiThinking || history.length === 0}
                className="inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-lg text-xs font-medium border border-stone-700 bg-stone-800 text-stone-200 hover:bg-stone-700 disabled:opacity-40 transition-colors"
              >
                <Undo2 className="w-3.5 h-3.5" />
                悔棋
              </button>
              <button
                type="button"
                onClick={() => resetGame(humanSide)}
                className="inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-lg text-xs font-semibold bg-amber-500 text-stone-950 hover:bg-amber-400 transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                重开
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
              AI 棋评解说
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
              棋谱记录 ({history.length} 步)
            </div>
            {history.length === 0 ? (
              <p className="text-xs text-stone-500">暂无棋谱记录</p>
            ) : (
              <div className="max-h-48 overflow-y-auto grid grid-cols-2 gap-1.5 pr-1">
                {history.map((m, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-stone-800/60 text-xs"
                  >
                    <span className="text-stone-500">{idx + 1}.</span>
                    <span
                      className={`font-serif font-semibold ${
                        m.piece.side === 'r' ? 'text-red-400' : 'text-stone-200'
                      }`}
                    >
                      {m.notation}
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
