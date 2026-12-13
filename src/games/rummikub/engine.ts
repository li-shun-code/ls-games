export type TileColor = 'red' | 'blue' | 'amber' | 'black';

export interface RummiTile {
  id: string;
  color: TileColor;
  num: number; // 1..13, or 0 for Joker
  isJoker?: boolean;
}

export interface TableMeld {
  id: string;
  tiles: RummiTile[];
}

export interface RummikubState {
  pool: RummiTile[];
  table: TableMeld[];
  humanHand: RummiTile[];
  aiHand: RummiTile[];
  humanMelded: boolean;
  aiMelded: boolean;
  requireInitial30: boolean;
  turn: 'human' | 'ai';
  winner: 'human' | 'ai' | 'draw' | null;
  lastAction: string;
}

export const TILE_COLOR_META: Record<TileColor, { name: string; text: string; ring: string }> = {
  red: { name: '红', text: 'text-rose-600', ring: 'border-rose-200' },
  blue: { name: '蓝', text: 'text-sky-600', ring: 'border-sky-200' },
  amber: { name: '橙', text: 'text-amber-600', ring: 'border-amber-200' },
  black: { name: '黑', text: 'text-stone-900', ring: 'border-stone-300' },
};

const ALL_COLORS: TileColor[] = ['red', 'blue', 'amber', 'black'];

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function createDeck(): RummiTile[] {
  const tiles: RummiTile[] = [];
  let idx = 1;
  for (let copy = 0; copy < 2; copy++) {
    for (const color of ALL_COLORS) {
      for (let num = 1; num <= 13; num++) {
        tiles.push({ id: `t_${idx++}`, color, num });
      }
    }
  }
  tiles.push({ id: `j_1`, color: 'red', num: 0, isJoker: true });
  tiles.push({ id: `j_2`, color: 'black', num: 0, isJoker: true });
  return shuffle(tiles);
}

export function sortTilesByNumber(tiles: RummiTile[]): RummiTile[] {
  const colorOrder: Record<TileColor, number> = { red: 0, blue: 1, amber: 2, black: 3 };
  return [...tiles].sort((a, b) => {
    if (a.isJoker && !b.isJoker) return 1;
    if (!a.isJoker && b.isJoker) return -1;
    if (a.num !== b.num) return a.num - b.num;
    return colorOrder[a.color] - colorOrder[b.color];
  });
}

export function sortTilesByColor(tiles: RummiTile[]): RummiTile[] {
  const colorOrder: Record<TileColor, number> = { red: 0, blue: 1, amber: 2, black: 3 };
  return [...tiles].sort((a, b) => {
    if (a.isJoker && !b.isJoker) return 1;
    if (!a.isJoker && b.isJoker) return -1;
    if (colorOrder[a.color] !== colorOrder[b.color]) {
      return colorOrder[a.color] - colorOrder[b.color];
    }
    return a.num - b.num;
  });
}

export function createRummikubGame(requireInitial30 = false): RummikubState {
  const pool = createDeck();
  const humanHand = sortTilesByNumber(pool.splice(0, 14));
  const aiHand = sortTilesByNumber(pool.splice(0, 14));

  return {
    pool,
    table: [],
    humanHand,
    aiHand,
    humanMelded: !requireInitial30,
    aiMelded: !requireInitial30,
    requireInitial30,
    turn: 'human',
    winner: null,
    lastAction: requireInitial30
      ? '开局！首次出牌需累计 ≥ 30 点（破冰），也可点击“提示”寻找牌组'
      : '开局！组成 3 张以上同色顺子或同数字异色刻子即可出牌',
  };
}

/** Validate a meld (Group of 3-4 same rank distinct colors, or Run of 3+ same color consecutive) */
export function validateMeld(tiles: RummiTile[]): { valid: boolean; type?: 'group' | 'run'; points: number; ordered: RummiTile[] } {
  if (tiles.length < 3) return { valid: false, points: 0, ordered: tiles };

  const jokers = tiles.filter((t) => t.isJoker);
  const normals = tiles.filter((t) => !t.isJoker);
  if (normals.length === 0) return { valid: false, points: 0, ordered: tiles };

  // Check Group: 3 or 4 tiles, all same num, all distinct colors
  if (tiles.length <= 4) {
    const rank = normals[0].num;
    const sameRank = normals.every((t) => t.num === rank);
    const colors = new Set(normals.map((t) => t.color));
    if (sameRank && colors.size === normals.length) {
      return {
        valid: true,
        type: 'group',
        points: rank * tiles.length,
        ordered: [...normals, ...jokers],
      };
    }
  }

  // Check Run: 3..13 tiles, all same color, consecutive numbers (with jokers filling gaps)
  const color = normals[0].color;
  if (normals.every((t) => t.color === color)) {
    const sorted = [...normals].sort((a, b) => a.num - b.num);
    // No duplicate numbers in a run
    let hasDup = false;
    for (let i = 1; i < sorted.length; i++) {
      if (sorted[i].num === sorted[i - 1].num) {
        hasDup = true;
        break;
      }
    }
    if (!hasDup && tiles.length <= 13) {
      let gaps = 0;
      for (let i = 1; i < sorted.length; i++) {
        gaps += sorted[i].num - sorted[i - 1].num - 1;
      }
      if (gaps <= jokers.length) {
        // Arrange tiles in run order and compute exact point sum
        const extraJokers = jokers.length - gaps;
        let startNum = sorted[0].num;
        let endNum = sorted[sorted.length - 1].num;
        let leftAdd = 0;
        let rightAdd = 0;
        for (let k = 0; k < extraJokers; k++) {
          if (endNum + 1 <= 13) {
            endNum += 1;
            rightAdd += 1;
          } else if (startNum - 1 >= 1) {
            startNum -= 1;
            leftAdd += 1;
          }
        }
        const ordered: RummiTile[] = [];
        let jIdx = 0;
        for (let i = 0; i < leftAdd; i++) ordered.push(jokers[jIdx++]);
        for (let i = 0; i < sorted.length; i++) {
          ordered.push(sorted[i]);
          if (i + 1 < sorted.length) {
            const g = sorted[i + 1].num - sorted[i].num - 1;
            for (let k = 0; k < g; k++) ordered.push(jokers[jIdx++]);
          }
        }
        for (let i = 0; i < rightAdd; i++) ordered.push(jokers[jIdx++]);

        const points = ((startNum + endNum) * (endNum - startNum + 1)) / 2;
        return { valid: true, type: 'run', points, ordered };
      }
    }
  }

  return { valid: false, points: 0, ordered: tiles };
}

/** Find a valid playable meld from a hand (greedy highest-value meld) */
export function findBestMeldInHand(hand: RummiTile[]): RummiTile[] | null {
  const candidates: { tiles: RummiTile[]; points: number }[] = [];
  const jokers = hand.filter((t) => t.isJoker);
  const normals = hand.filter((t) => !t.isJoker);

  // 1. Groups (same number, distinct colors)
  for (let num = 1; num <= 13; num++) {
    const byColor = new Map<TileColor, RummiTile>();
    for (const t of normals) {
      if (t.num === num && !byColor.has(t.color)) byColor.set(t.color, t);
    }
    const groupTiles = Array.from(byColor.values());
    if (groupTiles.length >= 3) {
      const check = validateMeld(groupTiles);
      if (check.valid) candidates.push({ tiles: check.ordered, points: check.points });
    } else if (groupTiles.length === 2 && jokers.length >= 1) {
      const withJ = [...groupTiles, jokers[0]];
      const check = validateMeld(withJ);
      if (check.valid) candidates.push({ tiles: check.ordered, points: check.points });
    }
  }

  // 2. Runs (same color consecutive)
  for (const color of ALL_COLORS) {
    const byNum = new Map<number, RummiTile>();
    for (const t of normals) {
      if (t.color === color && !byNum.has(t.num)) byNum.set(t.num, t);
    }
    const nums = Array.from(byNum.keys()).sort((a, b) => a - b);
    // Find contiguous runs
    let i = 0;
    while (i < nums.length) {
      let j = i;
      while (j + 1 < nums.length && nums[j + 1] === nums[j] + 1) j++;
      const runLen = j - i + 1;
      if (runLen >= 3) {
        const runTiles = nums.slice(i, j + 1).map((n) => byNum.get(n)!);
        const check = validateMeld(runTiles);
        if (check.valid) candidates.push({ tiles: check.ordered, points: check.points });
      } else if (runLen === 2 && jokers.length >= 1) {
        const runTiles = [...nums.slice(i, j + 1).map((n) => byNum.get(n)!), jokers[0]];
        const check = validateMeld(runTiles);
        if (check.valid) candidates.push({ tiles: check.ordered, points: check.points });
      }
      i = j + 1;
    }
    // Check 1-gap run with joker (e.g. 5, 7 + Joker)
    if (jokers.length >= 1) {
      for (let k = 0; k < nums.length - 1; k++) {
        if (nums[k + 1] === nums[k] + 2) {
          const runTiles = [byNum.get(nums[k])!, byNum.get(nums[k + 1])!, jokers[0]];
          const check = validateMeld(runTiles);
          if (check.valid) candidates.push({ tiles: check.ordered, points: check.points });
        }
      }
    }
  }

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => b.tiles.length - a.tiles.length || b.points - a.points);
  return candidates[0].tiles;
}

export function handPenaltySum(hand: RummiTile[]): number {
  return hand.reduce((sum, t) => sum + (t.isJoker ? 30 : t.num), 0);
}
