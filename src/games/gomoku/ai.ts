import {
  BOARD_SIZE,
  PlayerStone,
  Stone,
  checkWin,
  coordToLabel,
  formatBoardForLLM,
  labelToCoord,
} from './engine';
import { LLMConfig, callLLMChat, extractJSON, isLLMReady } from '../../services/llm';

export type GomokuDifficulty = 'easy' | 'medium' | 'hard';

const DIRS = [
  [0, 1],
  [1, 0],
  [1, 1],
  [1, -1],
] as const;

function scoreLine(count: number, openEnds: number): number {
  if (count >= 5) return 1_000_000;
  if (count === 4) {
    if (openEnds === 2) return 140_000;
    if (openEnds === 1) return 22_000;
  }
  if (count === 3) {
    if (openEnds === 2) return 18_000;
    if (openEnds === 1) return 1_800;
  }
  if (count === 2) {
    if (openEnds === 2) return 1_000;
    if (openEnds === 1) return 140;
  }
  if (count === 1 && openEnds === 2) return 28;
  return 0;
}

/**
 * Evaluates placing `stone` at `(row, col)` locally across all 4 axes,
 * including both contiguous runs and 1-gap patterns (跳冲四 / 跳活三).
 */
function evaluatePoint(board: Stone[][], row: number, col: number, stone: PlayerStone): number {
  let total = 0;
  let openThrees = 0;
  let fours = 0;
  let openFours = 0;

  for (const [dr, dc] of DIRS) {
    // Contiguous stones in + and - directions
    let posCount = 0;
    let r = row + dr;
    let c = col + dc;
    while (r >= 0 && r < BOARD_SIZE && c >= 0 && c < BOARD_SIZE && board[r][c] === stone) {
      posCount++;
      r += dr;
      c += dc;
    }
    const posOpen = r >= 0 && r < BOARD_SIZE && c >= 0 && c < BOARD_SIZE && board[r][c] === 0;
    // Check 1-gap extension on + side (e.g. X X . X)
    let posGapExt = 0;
    let posGapOpenAfter = false;
    if (posOpen) {
      let gr = r + dr;
      let gc = c + dc;
      while (gr >= 0 && gr < BOARD_SIZE && gc >= 0 && gc < BOARD_SIZE && board[gr][gc] === stone) {
        posGapExt++;
        gr += dr;
        gc += dc;
      }
      if (posGapExt > 0 && gr >= 0 && gr < BOARD_SIZE && gc >= 0 && gc < BOARD_SIZE && board[gr][gc] === 0) {
        posGapOpenAfter = true;
      }
    }

    let negCount = 0;
    r = row - dr;
    c = col - dc;
    while (r >= 0 && r < BOARD_SIZE && c >= 0 && c < BOARD_SIZE && board[r][c] === stone) {
      negCount++;
      r -= dr;
      c -= dc;
    }
    const negOpen = r >= 0 && r < BOARD_SIZE && c >= 0 && c < BOARD_SIZE && board[r][c] === 0;
    // Check 1-gap extension on - side
    let negGapExt = 0;
    let negGapOpenAfter = false;
    if (negOpen) {
      let gr = r - dr;
      let gc = c - dc;
      while (gr >= 0 && gr < BOARD_SIZE && gc >= 0 && gc < BOARD_SIZE && board[gr][gc] === stone) {
        negGapExt++;
        gr -= dr;
        gc -= dc;
      }
      if (negGapExt > 0 && gr >= 0 && gr < BOARD_SIZE && gc >= 0 && gc < BOARD_SIZE && board[gr][gc] === 0) {
        negGapOpenAfter = true;
      }
    }

    const count = 1 + posCount + negCount;
    const openEnds = (posOpen ? 1 : 0) + (negOpen ? 1 : 0);

    if (count >= 5) {
      total += 1_200_000;
    } else if (count === 4 && openEnds === 2) {
      openFours++;
      fours++;
      total += scoreLine(4, 2);
    } else if (count === 4 && openEnds === 1) {
      fours++;
      total += scoreLine(4, 1);
    } else {
      // Check gapped four (跳冲四): total 4 stones with 1 empty gap inside
      const gappedFourPos = posGapExt > 0 && count + posGapExt >= 4;
      const gappedFourNeg = negGapExt > 0 && count + negGapExt >= 4;
      if (gappedFourPos || gappedFourNeg) {
        fours++;
        total += 19_000;
      } else if (count === 3 && openEnds === 2) {
        openThrees++;
        total += scoreLine(3, 2);
      } else if (
        (posGapExt > 0 && count + posGapExt === 3 && negOpen && posGapOpenAfter) ||
        (negGapExt > 0 && count + negGapExt === 3 && posOpen && negGapOpenAfter)
      ) {
        // 跳活三 (e.g. . X . X X .)
        openThrees++;
        total += 13_500;
      } else {
        total += scoreLine(count, openEnds);
      }
    }
  }

  // Combo bonuses (double four, four-three, double three)
  if (openFours >= 1) total += 180_000;
  else if (fours >= 2) total += 170_000;
  else if (fours >= 1 && openThrees >= 1) total += 130_000;
  else if (openThrees >= 2) total += 65_000;

  // Mild center preference
  const centerDist = Math.abs(row - 7) + Math.abs(col - 7);
  total += Math.max(0, 14 - centerDist) * 5;

  return total;
}

function evaluateBoard(board: Stone[][], aiStone: PlayerStone): number {
  const oppStone: PlayerStone = aiStone === 1 ? 2 : 1;
  let aiScore = 0;
  let oppScore = 0;

  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      const cell = board[r][c];
      if (cell === 0) continue;

      for (const [dr, dc] of DIRS) {
        const pr = r - dr;
        const pc = c - dc;
        if (pr >= 0 && pr < BOARD_SIZE && pc >= 0 && pc < BOARD_SIZE && board[pr][pc] === cell) {
          continue;
        }

        let count = 0;
        let nr = r;
        let nc = c;
        while (nr >= 0 && nr < BOARD_SIZE && nc >= 0 && nc < BOARD_SIZE && board[nr][nc] === cell) {
          count++;
          nr += dr;
          nc += dc;
        }

        let openEnds = 0;
        if (pr >= 0 && pr < BOARD_SIZE && pc >= 0 && pc < BOARD_SIZE && board[pr][pc] === 0) {
          openEnds++;
        }
        if (nr >= 0 && nr < BOARD_SIZE && nc >= 0 && nc < BOARD_SIZE && board[nr][nc] === 0) {
          openEnds++;
        }

        const val = scoreLine(count, openEnds);
        if (cell === aiStone) aiScore += val;
        else oppScore += val;
      }
    }
  }

  // Defensive weight so AI strongly respects opponent threats
  return aiScore - oppScore * 1.18;
}

/** Returns a normalized advantage percentage (0..100) for `perspectiveStone` */
export function evaluateGomokuAdvantage(
  board: Stone[][],
  perspectiveStone: PlayerStone
): number {
  const raw = evaluateBoard(board, perspectiveStone);
  const scaled = Math.tanh(raw / 32000);
  return Math.round(50 + scaled * 48);
}

interface CandidateMove {
  row: number;
  col: number;
  priority: number;
  atk: number;
  def: number;
}

function getCandidateMoves(
  board: Stone[][],
  aiStone: PlayerStone,
  limit: number
): CandidateMove[] {
  const oppStone: PlayerStone = aiStone === 1 ? 2 : 1;
  const hasAnyStone = board.some((row) => row.some((cell) => cell !== 0));
  if (!hasAnyStone) {
    return [{ row: 7, col: 7, priority: 100, atk: 100, def: 0 }];
  }

  const visited = new Uint8Array(BOARD_SIZE * BOARD_SIZE);
  const candidates: CandidateMove[] = [];

  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      if (board[r][c] === 0) continue;
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const nr = r + dr;
          const nc = c + dc;
          if (nr < 0 || nr >= BOARD_SIZE || nc < 0 || nc >= BOARD_SIZE) continue;
          if (board[nr][nc] !== 0) continue;
          const idx = nr * BOARD_SIZE + nc;
          if (visited[idx]) continue;
          visited[idx] = 1;

          const atk = evaluatePoint(board, nr, nc, aiStone);
          const def = evaluatePoint(board, nr, nc, oppStone);
          candidates.push({
            row: nr,
            col: nc,
            atk,
            def,
            priority: Math.max(atk, def * 1.1) + Math.min(atk, def) * 0.38,
          });
        }
      }
    }
  }

  candidates.sort((a, b) => b.priority - a.priority);
  return candidates.slice(0, limit);
}

function minimax(
  board: Stone[][],
  depth: number,
  alpha: number,
  beta: number,
  maximizing: boolean,
  aiStone: PlayerStone,
  branchLimit: number,
  deadline: number
): number {
  const oppStone: PlayerStone = aiStone === 1 ? 2 : 1;
  if (depth === 0 || performance.now() > deadline) {
    return evaluateBoard(board, aiStone);
  }

  const currentStone = maximizing ? aiStone : oppStone;
  const candidates = getCandidateMoves(board, currentStone, branchLimit);
  if (candidates.length === 0) {
    return evaluateBoard(board, aiStone);
  }

  if (maximizing) {
    let best = -Infinity;
    for (const move of candidates) {
      board[move.row][move.col] = aiStone;
      let val: number;
      if (checkWin(board, move.row, move.col, aiStone)) {
        val = 10_000_000 + depth * 1000;
      } else {
        val = minimax(board, depth - 1, alpha, beta, false, aiStone, branchLimit, deadline);
      }
      board[move.row][move.col] = 0;

      if (val > best) best = val;
      if (best > alpha) alpha = best;
      if (beta <= alpha) break;
    }
    return best;
  } else {
    let best = Infinity;
    for (const move of candidates) {
      board[move.row][move.col] = oppStone;
      let val: number;
      if (checkWin(board, move.row, move.col, oppStone)) {
        val = -10_000_000 - depth * 1000;
      } else {
        val = minimax(board, depth - 1, alpha, beta, true, aiStone, branchLimit, deadline);
      }
      board[move.row][move.col] = 0;

      if (val < best) best = val;
      if (best < beta) beta = best;
      if (beta <= alpha) break;
    }
    return best;
  }
}

interface EvaluatedMove {
  row: number;
  col: number;
  label: string;
  score: number;
  tag: string;
  forced?: 'win' | 'block_win' | 'open_four' | 'block_open_four';
}

/** Runs tactical & Alpha-Beta analysis to produce ranked, annotated top moves */
function analyzeTopMoves(
  board: Stone[][],
  aiStone: PlayerStone,
  difficulty: GomokuDifficulty
): EvaluatedMove[] {
  const oppStone: PlayerStone = aiStone === 1 ? 2 : 1;
  const work = board.map((r) => [...r]);
  const candidates = getCandidateMoves(
    work,
    aiStone,
    difficulty === 'hard' ? 16 : difficulty === 'medium' ? 12 : 10
  );
  if (candidates.length === 0) {
    return [{ row: 7, col: 7, label: 'H8', score: 0, tag: '天元开局' }];
  }

  // 1. Immediate win (5-in-a-row)
  const winMoves: EvaluatedMove[] = [];
  for (const cand of candidates) {
    work[cand.row][cand.col] = aiStone;
    if (checkWin(work, cand.row, cand.col, aiStone)) {
      winMoves.push({
        row: cand.row,
        col: cand.col,
        label: coordToLabel(cand.row, cand.col),
        score: 20_000_000,
        tag: '一步成五绝杀！',
        forced: 'win',
      });
    }
    work[cand.row][cand.col] = 0;
  }
  if (winMoves.length > 0) return winMoves;

  // 2. Mandatory block (opponent wins in 1)
  const blockWinMoves: EvaluatedMove[] = [];
  for (const cand of candidates) {
    work[cand.row][cand.col] = oppStone;
    if (checkWin(work, cand.row, cand.col, oppStone)) {
      blockWinMoves.push({
        row: cand.row,
        col: cand.col,
        label: coordToLabel(cand.row, cand.col),
        score: 15_000_000 + cand.atk,
        tag: '必堵！对手冲四成五点',
        forced: 'block_win',
      });
    }
    work[cand.row][cand.col] = 0;
  }
  if (blockWinMoves.length > 0) {
    blockWinMoves.sort((a, b) => b.score - a.score);
    return blockWinMoves;
  }

  // 3. Own winning open-four / double-four / four-three
  const lethalAtk = candidates.filter((c) => c.atk >= 130_000);
  if (lethalAtk.length > 0) {
    return lethalAtk.slice(0, 3).map((c) => ({
      row: c.row,
      col: c.col,
      label: coordToLabel(c.row, c.col),
      score: 12_000_000 + c.atk,
      tag: '活四/冲四活三必胜攻势',
      forced: 'open_four',
    }));
  }

  // 4. Must defend opponent open-four / four-three threat
  const lethalDef = candidates.filter((c) => c.def >= 130_000);
  if (lethalDef.length > 0) {
    return lethalDef.slice(0, 3).map((c) => ({
      row: c.row,
      col: c.col,
      label: coordToLabel(c.row, c.col),
      score: 10_000_000 + c.def + c.atk * 0.5,
      tag: '紧急防守对手活四/双杀点',
      forced: 'block_open_four',
    }));
  }

  // 5. Alpha-Beta search for strategic moves
  const depth = difficulty === 'hard' ? 4 : difficulty === 'medium' ? 3 : 2;
  const branchLimit = difficulty === 'hard' ? 10 : 8;
  const deadline = performance.now() + (difficulty === 'hard' ? 900 : 450);

  const evaluated: EvaluatedMove[] = candidates.slice(0, branchLimit).map((cand) => {
    work[cand.row][cand.col] = aiStone;
    const score = minimax(work, depth - 1, -Infinity, Infinity, false, aiStone, branchLimit, deadline);
    work[cand.row][cand.col] = 0;

    let tag = '攻守兼顾要点';
    if (cand.atk >= 60_000) tag = '双活三强攻点';
    else if (cand.def >= 60_000) tag = '封堵对手双活三';
    else if (cand.atk >= 18_000 && cand.def >= 18_000) tag = '攻防一体要害';
    else if (cand.atk >= 18_000) tag = '构成冲四/活三进攻';
    else if (cand.def >= 18_000) tag = '拦截对手活三/冲四';

    return {
      row: cand.row,
      col: cand.col,
      label: coordToLabel(cand.row, cand.col),
      score,
      tag,
    };
  });

  evaluated.sort((a, b) => b.score - a.score);
  return evaluated;
}

export function computeProgramGomokuMove(
  board: Stone[][],
  aiStone: PlayerStone,
  difficulty: GomokuDifficulty
): { row: number; col: number; reason: string } {
  const evaluated = analyzeTopMoves(board, aiStone, difficulty);
  if (evaluated.length === 0) {
    return { row: 7, col: 7, reason: '天元开局，稳占中腹。' };
  }

  const top = evaluated[0];
  if (top.forced) {
    return {
      row: top.row,
      col: top.col,
      reason: `${top.label}：${top.tag}`,
    };
  }

  if (difficulty === 'easy') {
    const pool = evaluated.slice(0, Math.min(3, evaluated.length));
    const picked = pool[Math.floor(Math.random() * pool.length)];
    return {
      row: picked.row,
      col: picked.col,
      reason: `入门程序落子 ${picked.label}（${picked.tag}）。`,
    };
  }

  return {
    row: top.row,
    col: top.col,
    reason: `落子 ${top.label}（${top.tag}）。`,
  };
}

export async function computeGomokuMove(
  board: Stone[][],
  aiStone: PlayerStone,
  difficulty: GomokuDifficulty,
  useLLM: boolean,
  llmConfig: LLMConfig,
  recentMoves: string[]
): Promise<{ row: number; col: number; reason: string; byLLM: boolean; warning?: string }> {
  const evaluated = analyzeTopMoves(board, aiStone, useLLM ? 'hard' : difficulty);
  const best = evaluated[0];

  if (!useLLM || !isLLMReady(llmConfig)) {
    const prog = computeProgramGomokuMove(board, aiStone, difficulty);
    return { ...prog, byLLM: false };
  }

  // Zero-blunder tactical guard: immediate win or mandatory single-point block is executed without risking LLM hallucination
  if (best.forced && evaluated.length === 1) {
    return {
      row: best.row,
      col: best.col,
      reason: `战术锁定 ${best.label}：${best.tag}`,
      byLLM: true,
    };
  }

  // Filter candidate list to high-quality moves (never allow a blunder that drops far behind the best move)
  const topCandidates = evaluated.slice(0, 6).filter((m, idx) => {
    if (idx === 0) return true;
    if (best.forced) return !!m.forced;
    return best.score - m.score <= 25_000;
  });

  const stoneName = aiStone === 1 ? '黑棋 (X)' : '白棋 (O)';
  const oppName = aiStone === 1 ? '白棋 (O)' : '黑棋 (X)';

  const candidateLines = topCandidates
    .map((m, i) => `${i + 1}. ${m.label} —— ${m.tag}${i === 0 ? ' [引擎首选]' : ''}`)
    .join('\n');

  const systemPrompt = `你是一位五子棋九段职业棋手，当前执${stoneName}，对手执${oppName}。
你的决策铁律（严格按优先级执行）：
1. 我方能一步成五必下；对手有冲四/成五点必堵；
2. 优先抢占活四、冲四活三、双活三等必杀攻势，同时绝不漏防对手的活三与双杀；
3. 必须从下方【战术引擎严选候选点】中选择一个最合理落子（不要自己臆造不在候选列表中的偏僻坐标）。
只输出严格 JSON，不要输出任何额外文字：
{"coord": "H8", "reason": "不超过24字的精准棋理点评"}`;

  const userPrompt = `当前棋盘（列A-O，行1-15）：
${formatBoardForLLM(board)}

最近着法：${recentMoves.slice(-10).join(' -> ') || '开局第一手'}

战术引擎严选候选点（已过滤漏防与失误点）：
${candidateLines}

请从中选出最佳落子并输出 JSON：`;

  try {
    const raw = await callLLMChat(
      llmConfig,
      [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      { temperature: 0.25, maxTokens: 140, jsonMode: true }
    );

    const parsed = extractJSON<{ coord?: string; reason?: string }>(raw);
    const target = parsed?.coord ? labelToCoord(parsed.coord) : null;

    if (target && board[target.row][target.col] === 0) {
      // Verify the LLM picked from our safe high-value candidate set (prevents spatial hallucinations!)
      const matched = topCandidates.find((c) => c.row === target.row && c.col === target.col);
      if (matched) {
        return {
          row: matched.row,
          col: matched.col,
          reason: parsed?.reason?.trim() || `${matched.label}：${matched.tag}`,
          byLLM: true,
        };
      }
      // If LLM hallucinated a blunder outside safe candidates, enforce engine's best move
      return {
        row: best.row,
        col: best.col,
        reason: `${best.label}：${best.tag}`,
        byLLM: true,
      };
    }

    throw new Error(`模型返回了非法或已有棋子的位置 (${parsed?.coord ?? raw.slice(0, 40)})`);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    if (llmConfig.fallbackToProgramAI) {
      return {
        row: best.row,
        col: best.col,
        reason: `${best.label}：${best.tag}`,
        byLLM: false,
        warning: `大模型回退至程序 AI：${msg}`,
      };
    }
    throw err;
  }
}
