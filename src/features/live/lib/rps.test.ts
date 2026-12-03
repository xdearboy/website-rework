import { describe, expect, it } from 'vitest';
import { hashRpsCommit, resolveRpsWinner } from './rps';

describe('rps duel helpers', () => {
  it('resolves rock paper scissors matchups accurately', () => {
    expect(resolveRpsWinner('rock', 'rock')).toBe('draw');
    expect(resolveRpsWinner('rock', 'scissors')).toBe('a');
    expect(resolveRpsWinner('paper', 'rock')).toBe('a');
    expect(resolveRpsWinner('scissors', 'rock')).toBe('b');
  });

  it('produces consistent commit hashes that verify choice and nonce', () => {
    const commit = hashRpsCommit('scissors', 'abc123');
    expect(commit).toHaveLength(16);
    expect(hashRpsCommit('scissors', 'abc123')).toBe(commit);
    expect(hashRpsCommit('rock', 'abc123')).not.toBe(commit);
  });
});
