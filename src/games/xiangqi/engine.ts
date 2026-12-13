export type Side = 'r' | 'b'; // r: 红方 (bottom), b: 黑方 (top)
export type PieceType = 'k' | 'a' | 'e' | 'h' | 'r' | 'c' | 'p';

export interface Piece {
  side: Side;
  type: PieceType;
}

export type XiangqiBoard = (Piece | null)[][]; // 10 rows x 9 cols

export interface XiangqiMove {
  fromRow: number;
  fromCol: number;
  toRow: number;
  toCol: number;
  piece: Piece;
  captured?: Piece | null;
  notation?: string;
  reason?: string;
  byLLM?: boolean;
}

export const ROWS = 10;
export const COLS = 9;

export const PIECE_LABELS: Record<Side, Record<PieceType, string>> = {
  r: { k: '帅', a: '仕', e: '相', h: '马', r: '车', c: '炮', p: '兵' },
  b: { k: '将', a: '士', e: '象', h: '马', r: '车', c: '炮', p: '卒' },
};

const RED_COLS = ['九', '八', '七', '六', '五', '四', '三', '二', '一'];
const BLACK_COLS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];
const RED_NUMS = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九'];

export function createInitialBoard(): XiangqiBoard {
  const b: XiangqiBoard = Array.from({ length: ROWS }, () => Array<Piece | null>(COLS).fill(null));

  const place = (r: number, c: number, side: Side, type: PieceType) => {
    b[r][c] = { side, type };
  };

  // Black (top, rows 0..3)
  const backRow: PieceType[] = ['r', 'h', 'e', 'a', 'k', 'a', 'e', 'h', 'r'];
  backRow.forEach((t, c) => place(0, c, 'b', t));
  place(2, 1, 'b', 'c');
  place(2, 7, 'b', 'c');
  [0, 2, 4, 6, 8].forEach((c) => place(3, c, 'b', 'p'));

  // Red (bottom, rows 6..9)
  backRow.forEach((t, c) => place(9, c, 'r', t));
  place(7, 1, 'r', 'c');
  place(7, 7, 'r', 'c');
  [0, 2, 4, 6, 8].forEach((c) => place(6, c, 'r', 'p'));

  return b;
}

export function cloneXiangqiBoard(board: XiangqiBoard): XiangqiBoard {
  return board.map((row) => row.map((cell) => (cell ? { ...cell } : null)));
}

export function inBounds(r: number, c: number): boolean {
  return r >= 0 && r < ROWS && c >= 0 && c < COLS;
}

export function inPalace(r: number, c: number, side: Side): boolean {
  if (c < 3 || c > 5) return false;
  return side === 'r' ? r >= 7 && r <= 9 : r >= 0 && r <= 2;
}

export function getPseudoLegalMovesForPiece(
  board: XiangqiBoard,
  r: number,
  c: number
): { toRow: number; toCol: number }[] {
  const piece = board[r][c];
  if (!piece) return [];

  const moves: { toRow: number; toCol: number }[] = [];
  const { side, type } = piece;

  const canLand = (nr: number, nc: number) => {
    if (!inBounds(nr, nc)) return false;
    const target = board[nr][nc];
    return !target || target.side !== side;
  };

  if (type === 'k') {
    const dirs = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];
    for (const [dr, dc] of dirs) {
      const nr = r + dr;
      const nc = c + dc;
      if (inPalace(nr, nc, side) && canLand(nr, nc)) {
        moves.push({ toRow: nr, toCol: nc });
      }
    }
  } else if (type === 'a') {
    const dirs = [
      [1, 1],
      [1, -1],
      [-1, 1],
      [-1, -1],
    ];
    for (const [dr, dc] of dirs) {
      const nr = r + dr;
      const nc = c + dc;
      if (inPalace(nr, nc, side) && canLand(nr, nc)) {
        moves.push({ toRow: nr, toCol: nc });
      }
    }
  } else if (type === 'e') {
    const dirs = [
      [2, 2],
      [2, -2],
      [-2, 2],
      [-2, -2],
    ];
    for (const [dr, dc] of dirs) {
      const nr = r + dr;
      const nc = c + dc;
      const eyeR = r + dr / 2;
      const eyeC = c + dc / 2;
      if (!inBounds(nr, nc)) continue;
      // Cannot cross river
      if (side === 'r' && nr < 5) continue;
      if (side === 'b' && nr > 4) continue;
      // Elephant eye check
      if (board[eyeR][eyeC] !== null) continue;
      if (canLand(nr, nc)) {
        moves.push({ toRow: nr, toCol: nc });
      }
    }
  } else if (type === 'h') {
    const steps: [number, number, number, number][] = [
      [-2, -1, -1, 0],
      [-2, 1, -1, 0],
      [2, -1, 1, 0],
      [2, 1, 1, 0],
      [-1, -2, 0, -1],
      [1, -2, 0, -1],
      [-1, 2, 0, 1],
      [1, 2, 0, 1],
    ];
    for (const [dr, dc, legR, legC] of steps) {
      const nr = r + dr;
      const nc = c + dc;
      if (!inBounds(nr, nc)) continue;
      if (board[r + legR][c + legC] !== null) continue; // 蹩马腿
      if (canLand(nr, nc)) {
        moves.push({ toRow: nr, toCol: nc });
      }
    }
  } else if (type === 'r') {
    const dirs = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];
    for (const [dr, dc] of dirs) {
      let nr = r + dr;
      let nc = c + dc;
      while (inBounds(nr, nc)) {
        const target = board[nr][nc];
        if (!target) {
          moves.push({ toRow: nr, toCol: nc });
        } else {
          if (target.side !== side) moves.push({ toRow: nr, toCol: nc });
          break;
        }
        nr += dr;
        nc += dc;
      }
    }
  } else if (type === 'c') {
    const dirs = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];
    for (const [dr, dc] of dirs) {
      let nr = r + dr;
      let nc = c + dc;
      let jumped = false;
      while (inBounds(nr, nc)) {
        const target = board[nr][nc];
        if (!jumped) {
          if (!target) {
            moves.push({ toRow: nr, toCol: nc });
          } else {
            jumped = true;
          }
        } else {
          if (target) {
            if (target.side !== side) moves.push({ toRow: nr, toCol: nc });
            break;
          }
        }
        nr += dr;
        nc += dc;
      }
    }
  } else if (type === 'p') {
    const forward = side === 'r' ? -1 : 1;
    if (canLand(r + forward, c)) {
      moves.push({ toRow: r + forward, toCol: c });
    }
    const crossedRiver = side === 'r' ? r <= 4 : r >= 5;
    if (crossedRiver) {
      if (canLand(r, c - 1)) moves.push({ toRow: r, toCol: c - 1 });
      if (canLand(r, c + 1)) moves.push({ toRow: r, toCol: c + 1 });
    }
  }

  return moves;
}

export function findGeneral(board: XiangqiBoard, side: Side): { r: number; c: number } | null {
  const startR = side === 'r' ? 7 : 0;
  const endR = side === 'r' ? 9 : 2;
  for (let r = startR; r <= endR; r++) {
    for (let c = 3; c <= 5; c++) {
      const p = board[r][c];
      if (p && p.side === side && p.type === 'k') {
        return { r, c };
      }
    }
  }
  return null;
}

export function areGeneralsFacing(board: XiangqiBoard): boolean {
  const rk = findGeneral(board, 'r');
  const bk = findGeneral(board, 'b');
  if (!rk || !bk || rk.c !== bk.c) return false;
  for (let r = bk.r + 1; r < rk.r; r++) {
    if (board[r][rk.c] !== null) return false;
  }
  return true;
}

export function isInCheck(board: XiangqiBoard, side: Side): boolean {
  const king = findGeneral(board, side);
  if (!king) return true;
  if (areGeneralsFacing(board)) return true;

  const opp: Side = side === 'r' ? 'b' : 'r';
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const p = board[r][c];
      if (!p || p.side !== opp) continue;
      const targets = getPseudoLegalMovesForPiece(board, r, c);
      if (targets.some((t) => t.toRow === king.r && t.toCol === king.c)) {
        return true;
      }
    }
  }
  return false;
}

export function getLegalMovesForPiece(
  board: XiangqiBoard,
  r: number,
  c: number
): { toRow: number; toCol: number }[] {
  const piece = board[r][c];
  if (!piece) return [];

  const pseudo = getPseudoLegalMovesForPiece(board, r, c);
  const legal: { toRow: number; toCol: number }[] = [];

  for (const m of pseudo) {
    const captured = board[m.toRow][m.toCol];
    board[m.toRow][m.toCol] = piece;
    board[r][c] = null;

    if (!isInCheck(board, piece.side)) {
      legal.push(m);
    }

    board[r][c] = piece;
    board[m.toRow][m.toCol] = captured;
  }

  return legal;
}

export function getAllLegalMoves(board: XiangqiBoard, side: Side): XiangqiMove[] {
  const all: XiangqiMove[] = [];
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const p = board[r][c];
      if (!p || p.side !== side) continue;
      const targets = getLegalMovesForPiece(board, r, c);
      for (const t of targets) {
        all.push({
          fromRow: r,
          fromCol: c,
          toRow: t.toRow,
          toCol: t.toCol,
          piece: p,
          captured: board[t.toRow][t.toCol],
        });
      }
    }
  }
  return all;
}

export function formatXiangqiNotation(move: XiangqiMove): string {
  const { piece, fromRow, fromCol, toRow, toCol } = move;
  const label = PIECE_LABELS[piece.side][piece.type];
  const colNames = piece.side === 'r' ? RED_COLS : BLACK_COLS;
  const fromColStr = colNames[fromCol];

  if (fromRow === toRow) {
    return `${label}${fromColStr}平${colNames[toCol]}`;
  }

  const forward = piece.side === 'r' ? toRow < fromRow : toRow > fromRow;
  const action = forward ? '进' : '退';

  const isLinear = piece.type === 'r' || piece.type === 'c' || piece.type === 'p' || piece.type === 'k';
  if (isLinear) {
    const steps = Math.abs(toRow - fromRow);
    const stepStr = piece.side === 'r' ? RED_NUMS[steps] : String(steps);
    return `${label}${fromColStr}${action}${stepStr}`;
  } else {
    return `${label}${fromColStr}${action}${colNames[toCol]}`;
  }
}

export function formatXiangqiBoardForLLM(board: XiangqiBoard): string {
  const header = '   0  1  2  3  4  5  6  7  8';
  const rows = board.map((row, r) => {
    const cells = row
      .map((p) => {
        if (!p) return '· ';
        const ch = PIECE_LABELS[p.side][p.type];
        return p.side === 'r' ? `红${ch}` : `黑${ch}`;
      })
      .join(' ');
    const divider = r === 4 ? '\n   ------- 楚河 汉界 -------' : '';
    return `${r}: ${cells}${divider}`;
  });
  return [header, ...rows].join('\n');
}
