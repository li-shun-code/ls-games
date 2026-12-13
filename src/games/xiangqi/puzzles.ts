import { PieceType, ROWS, COLS, Side, XiangqiBoard } from './engine';

export interface XiangqiPuzzle {
  id: string;
  name: string;
  difficulty: string;
  description: string;
  board: XiangqiBoard;
}

function makeBoard(items: [number, number, Side, PieceType][]): XiangqiBoard {
  const b: XiangqiBoard = Array.from({ length: ROWS }, () => Array(COLS).fill(null));
  for (const [r, c, side, type] of items) {
    b[r][c] = { side, type };
  }
  return b;
}

export const XIANGQI_PUZZLES: XiangqiPuzzle[] = [
  {
    id: 'double-chariot',
    name: '残局一 · 双车错杀',
    difficulty: '入门杀法',
    description: '红先胜：巧用双车交替将军，两步绝杀黑将。',
    board: makeBoard([
      [0, 4, 'b', 'k'],
      [0, 3, 'b', 'a'],
      [1, 4, 'b', 'a'],
      [2, 2, 'b', 'r'],
      [2, 5, 'r', 'r'],
      [3, 3, 'r', 'r'],
      [9, 4, 'r', 'k'],
      [9, 5, 'r', 'a'],
    ]),
  },
  {
    id: 'horse-behind-cannon',
    name: '残局二 · 马后炮绝杀',
    difficulty: '经典杀法',
    description: '红先胜：借助炮架与卧槽马配合，一举锁死黑将退路。',
    board: makeBoard([
      [0, 3, 'b', 'k'],
      [0, 4, 'b', 'a'],
      [2, 4, 'b', 'e'],
      [3, 1, 'b', 'r'],
      [2, 2, 'r', 'h'],
      [4, 3, 'r', 'c'],
      [3, 5, 'r', 'r'],
      [9, 4, 'r', 'k'],
    ]),
  },
  {
    id: 'smothered-palace',
    name: '残局三 · 车炮闷宫',
    difficulty: '进阶杀法',
    description: '红先胜：弃车引离或炮打底士，完成教科书级杀局。',
    board: makeBoard([
      [0, 4, 'b', 'k'],
      [0, 3, 'b', 'a'],
      [0, 5, 'b', 'a'],
      [1, 4, 'b', 'e'],
      [2, 6, 'b', 'r'],
      [1, 1, 'r', 'r'],
      [5, 4, 'r', 'c'],
      [3, 5, 'r', 'p'],
      [9, 4, 'r', 'k'],
    ]),
  },
];
