import { describe, expect, it } from 'vitest';
import { createEmptyTttBoard, pickTttBotMove, resolveTttOutcome } from './ttt';

describe('tic-tac-toe helpers', () => {
  it('detects row, diagonal wins, and draws cleanly', () => {
    expect(resolveTttOutcome(createEmptyTttBoard())).toBeNull();
    expect(resolveTttOutcome(['X', 'X', 'X', null, 'O', null, 'O', null, null])).toBe('X');
    expect(resolveTttOutcome(['O', 'X', null, null, 'O', 'X', null, null, 'O'])).toBe('O');
    expect(resolveTttOutcome(['X', 'O', 'X', 'X', 'O', 'O', 'O', 'X', 'X'])).toBe('draw');
  });

  it('takes winning move or blocks opponent threat automatically', () => {
    expect(pickTttBotMove(['O', 'O', null, 'X', 'X', null, null, null, null], 'O')).toBe(2);
    expect(pickTttBotMove(['X', 'X', null, null, 'O', null, null, null, null], 'O')).toBe(2);
  });
});
