export const BOARD_SIZE = 15;

export type Stone = 0 | 1 | 2; // 0: empty, 1: black, 2: white
export type PlayerStone = 1 | 2;

export interface GomokuMove {
  row: number;
  col: number;
  stone: PlayerStone;
  reason?: string;
  byLLM?: boolean;
}

export const COL_LABELS = 'ABCDEFGHIJKLMNO'.split('');

export function createEmptyBoard(): Stone[][] {
  return Array.from({ length: BOARD_SIZE }, () => Array<Stone>(BOARD_SIZE).fill(0));
}

export function cloneBoard(board: Stone[][]): Stone[][] {
  return board.map((row) => [...row]);
}

export function coordToLabel(row: number, col: number): string {
  return `${COL_LABELS[col]}${BOARD_SIZE - row}`;
}

export function labelToCoord(label: string): { row: number; col: number } | null {
  const cleaned = label.trim().toUpperCase();
  const match = cleaned.match(/^([A-O])\s*(\d{1,2})$/);
  if (!match) return null;
  const col = COL_LABELS.indexOf(match[1]);
  const num = parseInt(match[2], 10);
  const row = BOARD_SIZE - num;
  if (col < 0 || col >= BOARD_SIZE || row < 0 || row >= BOARD_SIZE) return null;
  return { row, col };
}

const DIRECTIONS = [
  [0, 1],
  [1, 0],
  [1, 1],
  [1, -1],
] as const;

export function checkWin(
  board: Stone[][],
  row: number,
  col: number,
  stone: PlayerStone
): [number, number][] | null {
  for (const [dr, dc] of DIRECTIONS) {
    const line: [number, number][] = [[row, col]];

    let r = row + dr;
    let c = col + dc;
    while (r >= 0 && r < BOARD_SIZE && c >= 0 && c < BOARD_SIZE && board[r][c] === stone) {
      line.push([r, c]);
      r += dr;
      c += dc;
    }

    r = row - dr;
    c = col - dc;
    while (r >= 0 && r < BOARD_SIZE && c >= 0 && c < BOARD_SIZE && board[r][c] === stone) {
      line.unshift([r, c]);
      r -= dr;
      c -= dc;
    }

    if (line.length >= 5) {
      return line;
    }
  }
  return null;
}

export function isBoardFull(board: Stone[][]): boolean {
  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      if (board[r][c] === 0) return false;
    }
  }
  return true;
}

export function formatBoardForLLM(board: Stone[][]): string {
  const header = '   ' + COL_LABELS.join(' ');
  const rows = board.map((row, rIdx) => {
    const rowNum = String(BOARD_SIZE - rIdx).padStart(2, ' ');
    const cells = row
      .map((cell) => (cell === 1 ? 'X' : cell === 2 ? 'O' : '.'))
      .join(' ');
    return `${rowNum} ${cells}`;
  });
  return [header, ...rows].join('\n');
}
