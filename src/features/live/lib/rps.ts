export type RpsChoice = 'rock' | 'paper' | 'scissors';

const BEATS: Record<RpsChoice, RpsChoice> = {
  rock: 'scissors',
  scissors: 'paper',
  paper: 'rock',
};

export const RPS_CHOICES: readonly RpsChoice[] = ['rock', 'paper', 'scissors'];

export function resolveRpsWinner(a: RpsChoice, b: RpsChoice): 'draw' | 'a' | 'b' {
  if (a === b) return 'draw';
  return BEATS[a] === b ? 'a' : 'b';
}

export function pickRandomRpsChoice(): RpsChoice {
  return RPS_CHOICES[Math.floor(Math.random() * RPS_CHOICES.length)];
}

/** Deterministic FNV-1a 64-bit hex commitment for fair commit-reveal over plain WebSocket. */
export function hashRpsCommit(choice: RpsChoice, nonce: string): string {
  const input = `${choice}:${nonce}`;
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < input.length; i++) {
    const code = input.charCodeAt(i);
    h1 ^= code;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 ^= code + i;
    h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
  }
  return h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0');
}
