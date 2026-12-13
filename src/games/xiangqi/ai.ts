import {
  COLS,
  PieceType,
  ROWS,
  Side,
  XiangqiBoard,
  XiangqiMove,
  cloneXiangqiBoard,
  formatXiangqiBoardForLLM,
  formatXiangqiNotation,
  getAllLegalMoves,
  isInCheck,
} from './engine';
import { LLMConfig, callLLMChat, extractJSON, isLLMReady } from '../../services/llm';

export type XiangqiDifficulty = 'easy' | 'medium' | 'hard';

const PIECE_VALUE: Record<PieceType, number> = {
  k: 10000,
  r: 900,
  c: 460,
  h: 410,
  a: 210,
  e: 200,
  p: 100,
};

// Positional bonus from Red's perspective (row 0 is Black's back rank, row 9 is Red's back rank)
function getPositionBonus(type: PieceType, side: Side, r: number, c: number): number {
  const rr = side === 'r' ? r : 9 - r; // normalized so 9 is own back rank, 0 is enemy back rank
  const centerDist = Math.abs(c - 4);

  switch (type) {
    case 'p': {
      // Pawn becomes much stronger after crossing river (rr <= 4)
      if (rr <= 4) {
        return 95 + (4 - rr) * 12 + (4 - centerDist) * 10;
      }
      return (6 - rr) * 6;
    }
    case 'h': {
      // Horses prefer center and advanced positions, avoid edges
      const edgePenalty = c === 0 || c === 8 ? -25 : 0;
      return (4 - centerDist) * 10 + (9 - rr) * 5 + edgePenalty;
    }
    case 'c': {
      // Cannons like central file and river bank
      const centerBonus = c === 4 ? 28 : (4 - centerDist) * 6;
      const rankBonus = rr === 7 || rr === 4 || rr === 2 ? 15 : 0;
      return centerBonus + rankBonus;
    }
    case 'r': {
      // Chariots thrive on open ranks and enemy half
      return (9 - rr) * 7 + (4 - centerDist) * 5;
    }
    case 'a':
    case 'e': {
      return (4 - centerDist) * 4;
    }
    case 'k': {
      return rr === 9 && c === 4 ? 15 : 0;
    }
  }
}

function evaluateBoard(board: XiangqiBoard, aiSide: Side): number {
  let score = 0;
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const p = board[r][c];
      if (!p) continue;
      const val = PIECE_VALUE[p.type] + getPositionBonus(p.type, p.side, r, c);
      if (p.side === aiSide) score += val;
      else score -= val;
    }
  }
  return score;
}

function orderMoves(moves: XiangqiMove[]): XiangqiMove[] {
  return [...moves].sort((a, b) => {
    const scoreA = a.captured
      ? PIECE_VALUE[a.captured.type] * 10 - PIECE_VALUE[a.piece.type]
      : 0;
    const scoreB = b.captured
      ? PIECE_VALUE[b.captured.type] * 10 - PIECE_VALUE[b.piece.type]
      : 0;
    return scoreB - scoreA;
  });
}

function minimax(
  board: XiangqiBoard,
  depth: number,
  alpha: number,
  beta: number,
  maximizing: boolean,
  aiSide: Side,
  deadline: number
): number {
  const oppSide: Side = aiSide === 'r' ? 'b' : 'r';
  const currentSide = maximizing ? aiSide : oppSide;

  if (depth === 0 || performance.now() > deadline) {
    return evaluateBoard(board, aiSide);
  }

  const moves = orderMoves(getAllLegalMoves(board, currentSide));
  if (moves.length === 0) {
    // Checkmate or stalemate (in Xiangqi both lose for the side with no legal moves)
    return maximizing ? -999_000 - depth * 100 : 999_000 + depth * 100;
  }

  if (maximizing) {
    let best = -Infinity;
    for (const m of moves) {
      const cap = board[m.toRow][m.toCol];
      board[m.toRow][m.toCol] = m.piece;
      board[m.fromRow][m.fromCol] = null;

      const val = minimax(board, depth - 1, alpha, beta, false, aiSide, deadline);

      board[m.fromRow][m.fromCol] = m.piece;
      board[m.toRow][m.toCol] = cap;

      if (val > best) best = val;
      if (best > alpha) alpha = best;
      if (beta <= alpha) break;
    }
    return best;
  } else {
    let best = Infinity;
    for (const m of moves) {
      const cap = board[m.toRow][m.toCol];
      board[m.toRow][m.toCol] = m.piece;
      board[m.fromRow][m.fromCol] = null;

      const val = minimax(board, depth - 1, alpha, beta, true, aiSide, deadline);

      board[m.fromRow][m.fromCol] = m.piece;
      board[m.toRow][m.toCol] = cap;

      if (val < best) best = val;
      if (best < beta) beta = best;
      if (beta <= alpha) break;
    }
    return best;
  }
}

export function computeProgramXiangqiMove(
  board: XiangqiBoard,
  aiSide: Side,
  difficulty: XiangqiDifficulty
): { move: XiangqiMove; reason: string } | null {
  const work = cloneXiangqiBoard(board);
  const legalMoves = orderMoves(getAllLegalMoves(work, aiSide));
  if (legalMoves.length === 0) return null;

  if (difficulty === 'easy') {
    // Evaluate 1 ply and pick among top 4 for playful variety
    const scored = legalMoves.map((m) => {
      const cap = work[m.toRow][m.toCol];
      work[m.toRow][m.toCol] = m.piece;
      work[m.fromRow][m.fromCol] = null;
      const val = evaluateBoard(work, aiSide);
      work[m.fromRow][m.fromCol] = m.piece;
      work[m.toRow][m.toCol] = cap;
      return { m, val };
    });
    scored.sort((a, b) => b.val - a.val);
    const pool = scored.slice(0, Math.min(4, scored.length));
    const chosen = pool[Math.floor(Math.random() * pool.length)].m;
    const notation = formatXiangqiNotation(chosen);
    return {
      move: { ...chosen, notation },
      reason: `入门程序走「${notation}」。`,
    };
  }

  const depth = difficulty === 'hard' ? 3 : 2;
  const timeBudgetMs = difficulty === 'hard' ? 1400 : 600;
  const deadline = performance.now() + timeBudgetMs;

  let bestMove = legalMoves[0];
  let bestScore = -Infinity;

  for (const m of legalMoves) {
    const cap = work[m.toRow][m.toCol];
    work[m.toRow][m.toCol] = m.piece;
    work[m.fromRow][m.fromCol] = null;

    const val = minimax(work, depth - 1, -Infinity, Infinity, false, aiSide, deadline);

    work[m.fromRow][m.fromCol] = m.piece;
    work[m.toRow][m.toCol] = cap;

    // Slight tie-breaker jitter so games aren't identical
    const jitter = (Math.random() - 0.5) * 4;
    if (val + jitter > bestScore) {
      bestScore = val + jitter;
      bestMove = m;
    }
  }

  const notation = formatXiangqiNotation(bestMove);
  const testBoard = cloneXiangqiBoard(board);
  testBoard[bestMove.toRow][bestMove.toCol] = bestMove.piece;
  testBoard[bestMove.fromRow][bestMove.fromCol] = null;
  const givesCheck = isInCheck(testBoard, aiSide === 'r' ? 'b' : 'r');

  let reason = `经 Alpha-Beta ${depth} 层搜索，走「${notation}」稳固阵型。`;
  if (givesCheck) {
    reason = `走「${notation}」发起将军，施加战术压力！`;
  } else if (bestMove.captured) {
    reason = `走「${notation}」得子占优，扩大子力优势。`;
  }

  return { move: { ...bestMove, notation }, reason };
}

export async function computeXiangqiMove(
  board: XiangqiBoard,
  aiSide: Side,
  difficulty: XiangqiDifficulty,
  useLLM: boolean,
  llmConfig: LLMConfig,
  recentNotations: string[]
): Promise<{ move: XiangqiMove; reason: string; byLLM: boolean; warning?: string } | null> {
  const legalMoves = orderMoves(getAllLegalMoves(cloneXiangqiBoard(board), aiSide));
  if (legalMoves.length === 0) return null;

  if (!useLLM || !isLLMReady(llmConfig)) {
    const prog = computeProgramXiangqiMove(board, aiSide, difficulty);
    if (!prog) return null;
    return { ...prog, byLLM: false };
  }

  // Present numbered legal moves so the LLM focuses on strategy & never makes illegal moves
  const moveOptions = legalMoves.slice(0, 45).map((m, idx) => {
    const notation = formatXiangqiNotation(m);
    const capText = m.captured ? ` [吃子]` : '';
    return `${idx}: ${notation} (${m.fromRow},${m.fromCol}->${m.toRow},${m.toCol})${capText}`;
  });

  const sideName = aiSide === 'r' ? '红方' : '黑方';
  const systemPrompt = `你是一位中国象棋特级大师，当前执${sideName}。
请根据棋局形势、吃子价值、将军威胁与子力协调，从给出的【合法着法编号列表】中选择最优的一步。
必须只输出 JSON 格式，不要输出任何额外文字：
{"moveIndex": 0, "reason": "不超过25字的简短中文棋评"}`;

  const userPrompt = `当前棋盘（0-4行为黑方半场，5-9行为红方半场）：
${formatXiangqiBoardForLLM(board)}

最近招法：${recentNotations.slice(-10).join('、') || '开局'}

合法着法编号列表：
${moveOptions.join('\n')}

请选择最佳着法编号并输出 JSON：`;

  try {
    const raw = await callLLMChat(
      llmConfig,
      [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      { temperature: Math.min(llmConfig.temperature, 0.5), maxTokens: 160, jsonMode: true }
    );

    const parsed = extractJSON<{ moveIndex?: number; reason?: string }>(raw);
    if (
      parsed &&
      typeof parsed.moveIndex === 'number' &&
      Number.isInteger(parsed.moveIndex) &&
      parsed.moveIndex >= 0 &&
      parsed.moveIndex < Math.min(45, legalMoves.length)
    ) {
      const picked = legalMoves[parsed.moveIndex];
      const notation = formatXiangqiNotation(picked);
      return {
        move: { ...picked, notation },
        reason: parsed.reason || `大模型选择「${notation}」。`,
        byLLM: true,
      };
    }

    throw new Error(`模型返回的着法编号无效 (${parsed?.moveIndex ?? raw.slice(0, 40)})`);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    if (llmConfig.fallbackToProgramAI) {
      const prog = computeProgramXiangqiMove(board, aiSide, difficulty);
      if (!prog) return null;
      return {
        ...prog,
        byLLM: false,
        warning: `大模型回退至程序 AI：${msg}`,
      };
    }
    throw err;
  }
}
