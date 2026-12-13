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
    if (openEnds === 2) return 120_000;
    if (openEnds === 1) return 18_000;
  }
  if (count === 3) {
    if (openEnds === 2) return 14_000;
    if (openEnds === 1) return 1_600;
  }
  if (count === 2) {
    if (openEnds === 2) return 900;
    if (openEnds === 1) return 120;
  }
  if (count === 1 && openEnds === 2) return 25;
  return 0;
}

/** Evaluates placing `stone` at `(row, col)` locally across all 4 axes */
function evaluatePoint(board: Stone[][], row: number, col: number, stone: PlayerStone): number {
  let total = 0;
  let openThrees = 0;
  let fours = 0;

  for (const [dr, dc] of DIRS) {
    let count = 1;
    let openEnds = 0;

    // Positive direction
    let r = row + dr;
    let c = col + dc;
    while (r >= 0 && r < BOARD_SIZE && c >= 0 && c < BOARD_SIZE && board[r][c] === stone) {
      count++;
      r += dr;
      c += dc;
    }
    if (r >= 0 && r < BOARD_SIZE && c >= 0 && c < BOARD_SIZE && board[r][c] === 0) {
      openEnds++;
    }

    // Negative direction
    r = row - dr;
    c = col - dc;
    while (r >= 0 && r < BOARD_SIZE && c >= 0 && c < BOARD_SIZE && board[r][c] === stone) {
      count++;
      r -= dr;
      c -= dc;
    }
    if (r >= 0 && r < BOARD_SIZE && c >= 0 && c < BOARD_SIZE && board[r][c] === 0) {
      openEnds++;
    }

    if (count === 4 && openEnds >= 1) fours++;
    if (count === 3 && openEnds === 2) openThrees++;
    total += scoreLine(count, openEnds);
  }

  // Combo bonuses (double three, four-three)
  if (fours >= 2) total += 150_000;
  else if (fours >= 1 && openThrees >= 1) total += 95_000;
  else if (openThrees >= 2) total += 45_000;

  // Mild center preference
  const centerDist = Math.abs(row - 7) + Math.abs(col - 7);
  total += Math.max(0, 14 - centerDist) * 4;

  return total;
}

function evaluateBoard(board: Stone[][], aiStone: PlayerStone): number {
  const oppStone: PlayerStone = aiStone === 1 ? 2 : 1;
  let aiScore = 0;
  let oppScore = 0;

  // Scan all 4 directions for runs
  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      const cell = board[r][c];
      if (cell === 0) continue;

      for (const [dr, dc] of DIRS) {
        // Only start from the beginning of a contiguous run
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

  // Slight defensive weight so AI respects opponent threats
  return aiScore - oppScore * 1.15;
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

function getCandidateMoves(
  board: Stone[][],
  aiStone: PlayerStone,
  limit: number
): { row: number; col: number; priority: number }[] {
  const oppStone: PlayerStone = aiStone === 1 ? 2 : 1;
  const hasAnyStone = board.some((row) => row.some((cell) => cell !== 0));
  if (!hasAnyStone) {
    return [{ row: 7, col: 7, priority: 100 }];
  }

  const visited = new Uint8Array(BOARD_SIZE * BOARD_SIZE);
  const candidates: { row: number; col: number; priority: number }[] = [];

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
            priority: Math.max(atk, def * 1.08) + Math.min(atk, def) * 0.35,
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
  branchLimit: number
): number {
  const oppStone: PlayerStone = aiStone === 1 ? 2 : 1;
  if (depth === 0) {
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
        val = minimax(board, depth - 1, alpha, beta, false, aiStone, branchLimit);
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
        val = minimax(board, depth - 1, alpha, beta, true, aiStone, branchLimit);
      }
      board[move.row][move.col] = 0;

      if (val < best) best = val;
      if (best < beta) beta = best;
      if (beta <= alpha) break;
    }
    return best;
  }
}

export function computeProgramGomokuMove(
  board: Stone[][],
  aiStone: PlayerStone,
  difficulty: GomokuDifficulty
): { row: number; col: number; reason: string } {
  const oppStone: PlayerStone = aiStone === 1 ? 2 : 1;
  const work = board.map((r) => [...r]);

  const candidates = getCandidateMoves(
    work,
    aiStone,
    difficulty === 'hard' ? 14 : difficulty === 'medium' ? 12 : 10
  );
  if (candidates.length === 0) {
    return { row: 7, col: 7, reason: '天元开局，稳占中腹。' };
  }
  if (candidates.length === 1) {
    return {
      row: candidates[0].row,
      col: candidates[0].col,
      reason: '落子天元，控制全局。',
    };
  }

  // 1. Immediate win check
  for (const cand of candidates) {
    work[cand.row][cand.col] = aiStone;
    const win = checkWin(work, cand.row, cand.col, aiStone);
    work[cand.row][cand.col] = 0;
    if (win) {
      return {
        row: cand.row,
        col: cand.col,
        reason: `发现必胜五连点 ${coordToLabel(cand.row, cand.col)}，直接终结对局。`,
      };
    }
  }

  // 2. Immediate block opponent win
  for (const cand of candidates) {
    work[cand.row][cand.col] = oppStone;
    const oppWin = checkWin(work, cand.row, cand.col, oppStone);
    work[cand.row][cand.col] = 0;
    if (oppWin) {
      return {
        row: cand.row,
        col: cand.col,
        reason: `封堵对手在 ${coordToLabel(cand.row, cand.col)} 的冲四/成五威胁。`,
      };
    }
  }

  // 3. Easy mode: greedy with slight variety
  if (difficulty === 'easy') {
    const topK = candidates.slice(0, Math.min(3, candidates.length));
    const picked = topK[Math.floor(Math.random() * topK.length)];
    return {
      row: picked.row,
      col: picked.col,
      reason: `入门程序评估后选择 ${coordToLabel(picked.row, picked.col)}。`,
    };
  }

  // 4. Alpha-Beta Minimax
  const depth = difficulty === 'hard' ? 3 : 2;
  const branchLimit = difficulty === 'hard' ? 10 : 8;

  let bestMove = candidates[0];
  let bestScore = -Infinity;

  for (const cand of candidates.slice(0, branchLimit)) {
    work[cand.row][cand.col] = aiStone;
    const score = minimax(work, depth - 1, -Infinity, Infinity, false, aiStone, branchLimit);
    work[cand.row][cand.col] = 0;

    if (score > bestScore) {
      bestScore = score;
      bestMove = cand;
    }
  }

  const label = coordToLabel(bestMove.row, bestMove.col);
  const tacticHint =
    bestScore > 50_000
      ? `发起强攻，在 ${label} 构造高威胁棋形。`
      : bestScore < -30_000
      ? `局势吃紧，于 ${label} 重点防守反击。`
      : `经 Alpha-Beta ${depth} 层搜索，落子 ${label} 兼顾攻守平衡。`;

  return { row: bestMove.row, col: bestMove.col, reason: tacticHint };
}

export async function computeGomokuMove(
  board: Stone[][],
  aiStone: PlayerStone,
  difficulty: GomokuDifficulty,
  useLLM: boolean,
  llmConfig: LLMConfig,
  recentMoves: string[]
): Promise<{ row: number; col: number; reason: string; byLLM: boolean; warning?: string }> {
  if (!useLLM || !isLLMReady(llmConfig)) {
    const prog = computeProgramGomokuMove(board, aiStone, difficulty);
    return { ...prog, byLLM: false };
  }

  // Provide top candidate hints to help the LLM avoid spatial blind spots while letting it choose freely
  const topCandidates = getCandidateMoves(board, aiStone, 10).map((c) =>
    coordToLabel(c.row, c.col)
  );
  const stoneName = aiStone === 1 ? '黑棋 (X)' : '白棋 (O)';
  const oppName = aiStone === 1 ? '白棋 (O)' : '黑棋 (X)';

  const systemPrompt = `你是一位精通五子棋的棋手。棋盘为 15x15，列从左到右为 A-O，行从下到上为 1-15（顶部为15行，底部为1行）。
你执 ${stoneName}，对手执 ${oppName}。
请仔细检查活三、冲四、活四与防守要点，选择一个当前为空（'.'）的合法落子坐标。
必须只输出 JSON 格式，不要输出任何额外文字：
{"coord": "H8", "reason": "不超过25字的简短中文着法解析"}`;

  const userPrompt = `当前棋盘状态：
${formatBoardForLLM(board)}

最近着法：${recentMoves.slice(-10).join(' -> ') || '开局第一手'}
局部活跃候选点参考：${topCandidates.join(', ')}

请输出你的下一步落子 JSON：`;

  try {
    const raw = await callLLMChat(
      llmConfig,
      [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      { temperature: Math.min(llmConfig.temperature, 0.5), maxTokens: 160, jsonMode: true }
    );

    const parsed = extractJSON<{ coord?: string; row?: number; col?: number; reason?: string }>(
      raw
    );
    let target: { row: number; col: number } | null = null;
    if (parsed?.coord) {
      target = labelToCoord(parsed.coord);
    } else if (
      typeof parsed?.row === 'number' &&
      typeof parsed?.col === 'number' &&
      parsed.row >= 0 &&
      parsed.row < BOARD_SIZE &&
      parsed.col >= 0 &&
      parsed.col < BOARD_SIZE
    ) {
      target = { row: parsed.row, col: parsed.col };
    }

    if (target && board[target.row][target.col] === 0) {
      return {
        row: target.row,
        col: target.col,
        reason: parsed?.reason || `大模型选择落子 ${coordToLabel(target.row, target.col)}。`,
        byLLM: true,
      };
    }

    throw new Error(`模型返回了非法或已有棋子的位置 (${parsed?.coord ?? raw.slice(0, 40)})`);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    if (llmConfig.fallbackToProgramAI) {
      const fallback = computeProgramGomokuMove(board, aiStone, difficulty);
      return {
        ...fallback,
        byLLM: false,
        warning: `大模型回退至程序 AI：${msg}`,
      };
    }
    throw err;
  }
}
