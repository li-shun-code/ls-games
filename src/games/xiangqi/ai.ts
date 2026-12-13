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

function getPositionBonus(type: PieceType, side: Side, r: number, c: number): number {
  const rr = side === 'r' ? r : 9 - r;
  const centerDist = Math.abs(c - 4);

  switch (type) {
    case 'p': {
      if (rr <= 4) {
        return 95 + (4 - rr) * 14 + (4 - centerDist) * 12;
      }
      return (6 - rr) * 6;
    }
    case 'h': {
      const edgePenalty = c === 0 || c === 8 ? -28 : 0;
      return (4 - centerDist) * 11 + (9 - rr) * 6 + edgePenalty;
    }
    case 'c': {
      const centerBonus = c === 4 ? 32 : (4 - centerDist) * 7;
      const rankBonus = rr === 7 || rr === 4 || rr === 2 ? 16 : 0;
      return centerBonus + rankBonus;
    }
    case 'r': {
      return (9 - rr) * 8 + (4 - centerDist) * 6;
    }
    case 'a':
    case 'e': {
      return (4 - centerDist) * 5;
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

interface ScoredXiangqiMove {
  move: XiangqiMove;
  notation: string;
  score: number;
  givesCheck: boolean;
  isCheckmate: boolean;
}

function rankXiangqiMoves(
  board: XiangqiBoard,
  aiSide: Side,
  depth: number,
  timeBudgetMs: number
): ScoredXiangqiMove[] {
  const oppSide: Side = aiSide === 'r' ? 'b' : 'r';
  const work = cloneXiangqiBoard(board);
  const legalMoves = orderMoves(getAllLegalMoves(work, aiSide));
  if (legalMoves.length === 0) return [];

  const deadline = performance.now() + timeBudgetMs;
  const scored: ScoredXiangqiMove[] = [];

  for (const m of legalMoves) {
    const cap = work[m.toRow][m.toCol];
    work[m.toRow][m.toCol] = m.piece;
    work[m.fromRow][m.fromCol] = null;

    const oppMoves = getAllLegalMoves(work, oppSide);
    const isCheckmate = oppMoves.length === 0;
    const givesCheck = isInCheck(work, oppSide);

    let val: number;
    if (isCheckmate) {
      val = 1_000_000;
    } else {
      val = minimax(work, depth - 1, -Infinity, Infinity, false, aiSide, deadline);
    }

    work[m.fromRow][m.fromCol] = m.piece;
    work[m.toRow][m.toCol] = cap;

    scored.push({
      move: m,
      notation: formatXiangqiNotation(m),
      score: val,
      givesCheck,
      isCheckmate,
    });
  }

  scored.sort((a, b) => b.score - a.score);
  return scored;
}

export function computeProgramXiangqiMove(
  board: XiangqiBoard,
  aiSide: Side,
  difficulty: XiangqiDifficulty
): { move: XiangqiMove; reason: string } | null {
  const depth = difficulty === 'hard' ? 3 : difficulty === 'medium' ? 2 : 1;
  const budget = difficulty === 'hard' ? 1400 : difficulty === 'medium' ? 650 : 200;
  const ranked = rankXiangqiMoves(board, aiSide, depth, budget);
  if (ranked.length === 0) return null;

  if (difficulty === 'easy') {
    const pool = ranked.slice(0, Math.min(4, ranked.length));
    const chosen = pool[Math.floor(Math.random() * pool.length)];
    return {
      move: { ...chosen.move, notation: chosen.notation },
      reason: `入门程序走「${chosen.notation}」。`,
    };
  }

  const best = ranked[0];
  let reason = `经 ${depth} 层战术搜索，走「${best.notation}」稳固阵型。`;
  if (best.isCheckmate) {
    reason = `走「${best.notation}」绝杀制胜！`;
  } else if (best.givesCheck) {
    reason = `走「${best.notation}」发起将军，施加战术压力！`;
  } else if (best.move.captured) {
    reason = `走「${best.notation}」得子占优，扩大子力优势。`;
  }

  return { move: { ...best.move, notation: best.notation }, reason };
}

export async function computeXiangqiMove(
  board: XiangqiBoard,
  aiSide: Side,
  difficulty: XiangqiDifficulty,
  useLLM: boolean,
  llmConfig: LLMConfig,
  recentNotations: string[]
): Promise<{ move: XiangqiMove; reason: string; byLLM: boolean; warning?: string } | null> {
  const depth = useLLM ? 3 : difficulty === 'hard' ? 3 : difficulty === 'medium' ? 2 : 1;
  const budget = useLLM ? 1000 : difficulty === 'hard' ? 1400 : 600;
  const ranked = rankXiangqiMoves(board, aiSide, depth, budget);
  if (ranked.length === 0) return null;

  if (!useLLM || !isLLMReady(llmConfig)) {
    const prog = computeProgramXiangqiMove(board, aiSide, difficulty);
    if (!prog) return null;
    return { ...prog, byLLM: false };
  }

  const best = ranked[0];
  // Immediate checkmate: execute directly without risking LLM mistake
  if (best.isCheckmate) {
    return {
      move: { ...best.move, notation: best.notation },
      reason: `绝杀定音：「${best.notation}」！`,
      byLLM: true,
    };
  }

  // Only expose top non-blunder moves (within 150 centipawns of best) to LLM
  const safeTop = ranked
    .slice(0, 8)
    .filter((item, idx) => idx === 0 || best.score - item.score <= 150);

  const moveOptions = safeTop.map((item, idx) => {
    const tags: string[] = [];
    if (idx === 0) tags.push('引擎首选');
    if (item.givesCheck) tags.push('将军');
    if (item.move.captured) tags.push('吃子');
    tags.push(`局势分:${item.score > 0 ? '+' : ''}${Math.round(item.score)}`);
    return `${idx}: ${item.notation} [${tags.join(' | ')}]`;
  });

  const sideName = aiSide === 'r' ? '红方' : '黑方';
  const systemPrompt = `你是一位中国象棋特级大师，当前执${sideName}。
你的行棋铁律：
1. 绝不白送大子（车/马/炮），有绝杀或强先手必争；
2. 兼顾出车占肋、马炮配合、兵卒渡河与九宫防守；
3. 必须从下方【战术引擎严选的高分招法】中选择最优的一步（列表已剔除丢子漏杀昏招）。
只输出严格 JSON，不要输出任何额外文字：
{"moveIndex": 0, "reason": "不超过24字的精准象棋评注"}`;

  const userPrompt = `当前棋盘（0-4行为黑方半场，5-9行为红方半场）：
${formatXiangqiBoardForLLM(board)}

最近招法：${recentNotations.slice(-10).join('、') || '开局'}

战术引擎严选招法（编号 0~${safeTop.length - 1}）：
${moveOptions.join('\n')}

请选择最佳招法编号并输出 JSON：`;

  try {
    const raw = await callLLMChat(
      llmConfig,
      [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      { temperature: 0.25, maxTokens: 140, jsonMode: true }
    );

    const parsed = extractJSON<{ moveIndex?: number; reason?: string }>(raw);
    if (
      parsed &&
      typeof parsed.moveIndex === 'number' &&
      Number.isInteger(parsed.moveIndex) &&
      parsed.moveIndex >= 0 &&
      parsed.moveIndex < safeTop.length
    ) {
      const picked = safeTop[parsed.moveIndex];
      return {
        move: { ...picked.move, notation: picked.notation },
        reason: parsed.reason?.trim() || `走「${picked.notation}」，稳步施压。`,
        byLLM: true,
      };
    }

    throw new Error(`模型返回的着法编号无效 (${parsed?.moveIndex ?? raw.slice(0, 40)})`);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    if (llmConfig.fallbackToProgramAI) {
      return {
        move: { ...best.move, notation: best.notation },
        reason: `走「${best.notation}」。`,
        byLLM: false,
        warning: `大模型回退至程序 AI：${msg}`,
      };
    }
    throw err;
  }
}
