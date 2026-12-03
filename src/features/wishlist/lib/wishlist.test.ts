import { describe, expect, it } from 'vitest';
import type { WishlistItem } from '../types';
import {
  countWishlistOccasions,
  filterWishlistItems,
  groupWishlistByTier,
  isReservationMine,
  pickLocalizedText,
  summarizeWishlistAvailability,
} from './wishlist';

const sampleItems: WishlistItem[] = [
  {
    id: 'item-1',
    tier: 'S+',
    occasions: ['birthday'],
    title: { ru: 'первый подарок', en: 'first gift' },
  },
  {
    id: 'item-2',
    tier: 'A',
    occasions: ['new_year'],
    title: { ru: 'второй подарок', en: 'second gift' },
  },
  {
    id: 'item-3',
    tier: 'S',
    occasions: ['birthday', 'new_year'],
    title: { ru: 'общий подарок', en: 'shared gift' },
  },
];

describe('wishlist helpers', () => {
  it('picks localized text for ru and en', () => {
    expect(pickLocalizedText({ ru: 'привет', en: 'hello' }, 'ru')).toBe('привет');
    expect(pickLocalizedText({ ru: 'привет', en: 'hello' }, 'en')).toBe('hello');
  });

  it('filters items by occasion', () => {
    expect(filterWishlistItems(sampleItems, 'all')).toHaveLength(3);
    expect(filterWishlistItems(sampleItems, 'birthday').map((i) => i.id)).toEqual([
      'item-1',
      'item-3',
    ]);
    expect(filterWishlistItems(sampleItems, 'new_year').map((i) => i.id)).toEqual([
      'item-2',
      'item-3',
    ]);
    expect(
      filterWishlistItems(sampleItems, 'all', true, new Set(['item-1'])).map((i) => i.id)
    ).toEqual(['item-2', 'item-3']);
  });

  it('groups filtered items by tier in order', () => {
    const grouped = groupWishlistByTier(sampleItems, 'birthday');
    expect(grouped['S+'].map((i) => i.id)).toEqual(['item-1']);
    expect(grouped.S.map((i) => i.id)).toEqual(['item-3']);
    expect(grouped.A).toEqual([]);
    expect(grouped.F).toEqual([]);
  });

  it('counts items per occasion filter', () => {
    expect(countWishlistOccasions(sampleItems)).toEqual({
      all: 3,
      birthday: 2,
      new_year: 2,
    });
  });

  it('identifies reservations owned by token or matching github user', () => {
    const anonReservation = {
      itemId: 'item-1',
      reservedBy: 'friend',
      githubId: null,
      login: null,
      avatarUrl: null,
      createdAt: '2026-12-03T10:00:00.000Z',
    };
    const githubReservation = {
      itemId: 'item-2',
      reservedBy: 'alice',
      githubId: 42,
      login: 'alice',
      avatarUrl: 'https://avatars/42',
      createdAt: '2026-12-03T10:00:00.000Z',
    };
    const alice = { githubId: 42, login: 'alice', avatarUrl: 'https://avatars/42' };

    expect(isReservationMine(undefined, alice, 'token')).toBe(false);
    expect(isReservationMine(anonReservation, null, 'token')).toBe(true);
    expect(isReservationMine(anonReservation, alice)).toBe(false);
    expect(isReservationMine(githubReservation, alice)).toBe(true);
    expect(isReservationMine(githubReservation, { ...alice, githubId: 99 })).toBe(false);
  });

  it('summarizes available, reserved, and gifted items', () => {
    const items: WishlistItem[] = [
      ...sampleItems,
      {
        id: 'item-4',
        tier: 'B',
        occasions: ['birthday'],
        title: { ru: 'подарено', en: 'gifted' },
        gifted: true,
      },
    ];

    expect(summarizeWishlistAvailability(items, new Set(['item-1']))).toEqual({
      total: 4,
      available: 2,
      reserved: 1,
      gifted: 1,
    });
  });
});
