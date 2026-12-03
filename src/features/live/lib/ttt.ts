export type TttMark = 'X' | 'O';
export type TttCell = TttMark | null;
export type TttBoard = readonly TttCell[];

const WIN_LINES: readonly [number, number, number][] = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

export function createEmptyTttBoard(): TttCell[] {
  return Array.from({ length: 9 }, () => null);
}

export function resolveTttOutcome(board: TttBoard): TttMark | 'draw' | null {
  for (const [a, b, c] of WIN_LINES) {
    const mark = board[a];
    if (mark && mark === board[b] && mark === board[c]) {
      return mark;
    }
  }
  return board.every((cell) => cell !== null) ? 'draw' : null;
}

function findWinningMove(board: TttBoard, mark: TttMark): number | null {
  for (let i = 0; i < 9; i++) {
    if (board[i] !== null) continue;
    const next = [...board];
    next[i] = mark;
    if (resolveTttOutcome(next) === mark) return i;
  }
  return null;
}

export function pickTttBotMove(board: TttBoard, botMark: TttMark = 'O'): number | null {
  const humanMark: TttMark = botMark === 'O' ? 'X' : 'O';
  const winIdx = findWinningMove(board, botMark);
  if (winIdx !== null) return winIdx;

  const blockIdx = findWinningMove(board, humanMark);
  if (blockIdx !== null) return blockIdx;

  if (board[4] === null) return 4;

  const preferred = [0, 2, 6, 8, 1, 3, 5, 7].filter((idx) => board[idx] === null);
  if (preferred.length === 0) return null;
  return preferred[Math.floor(Math.random() * preferred.length)];
}
