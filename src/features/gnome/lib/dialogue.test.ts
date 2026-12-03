import { describe, expect, it } from 'vitest';
import { buildTopicReply, replyFromGnome } from './dialogue';

describe('winter gnome dialogue', () => {
  it('returns countdown to new year and Dec 29 birthday', () => {
    const dec3 = new Date('2026-12-03T12:00:00Z');
    const ruReply = buildTopicReply('countdown', 'ru', 0, dec3);
    expect(ruReply.text).toContain('29 декабря');

    const enReply = buildTopicReply('countdown', 'en', 0, dec3);
    expect(enReply.text).toContain('Dec 29');
  });

  it('returns wishlist action route, dance, and fireworks flags', () => {
    expect(buildTopicReply('wishlist', 'ru').actionRoute).toBe('/wishlist');
    expect(buildTopicReply('dance', 'ru').triggerDance).toBe(true);
    expect(buildTopicReply('fireworks', 'en').triggerBurst).toBe(true);
  });

  it('matches keywords in free-text replies', () => {
    expect(replyFromGnome('привет гном', 'ru').text.length).toBeGreaterThan(0);
    expect(replyFromGnome('потанцуй пожалуйста', 'ru').triggerDance).toBe(true);
    expect(replyFromGnome('запусти салют пожалуйста', 'ru').triggerBurst).toBe(true);
    expect(replyFromGnome('/snowstorm', 'en').triggerSnowstorm).toBe(true);
    expect(replyFromGnome('what is in your wishlist', 'en').actionRoute).toBe('/wishlist');
    expect(replyFromGnome('tell me a k3s devops story', 'en').text.length).toBeGreaterThan(0);
  });
});
