import type { SupportedLanguage } from '@/i18n';
import type { SessionUser } from '@/shared/lib/auth-client';
import type { LocalizedText, WishlistFilter, WishlistItem, WishlistTier } from '../types';
import type { WishlistReservation } from './wishlist-client';

const TIER_ORDER: WishlistTier[] = ['S+', 'S', 'A', 'B', 'C', 'D', 'F'];

export function pickLocalizedText(text: LocalizedText, lang: SupportedLanguage): string {
  return lang === 'en' ? text.en : text.ru;
}

export function filterWishlistItems(
  items: WishlistItem[],
  filter: WishlistFilter,
  onlyAvailable = false,
  reservedIds: ReadonlySet<string> = new Set()
): WishlistItem[] {
  return items.filter((item) => {
    if (filter !== 'all' && !item.occasions.includes(filter)) return false;
    if (onlyAvailable && (item.gifted || reservedIds.has(item.id))) return false;
    return true;
  });
}

export function groupWishlistByTier(
  items: WishlistItem[],
  filter: WishlistFilter,
  onlyAvailable = false,
  reservedIds: ReadonlySet<string> = new Set()
): Record<WishlistTier, WishlistItem[]> {
  const grouped: Record<WishlistTier, WishlistItem[]> = {
    'S+': [],
    S: [],
    A: [],
    B: [],
    C: [],
    D: [],
    F: [],
  };

  for (const item of filterWishlistItems(items, filter, onlyAvailable, reservedIds)) {
    if (TIER_ORDER.includes(item.tier)) {
      grouped[item.tier].push(item);
    }
  }

  return grouped;
}

export function countWishlistOccasions(items: WishlistItem[]): Record<WishlistFilter, number> {
  let birthday = 0;
  let newYear = 0;

  for (const item of items) {
    if (item.occasions.includes('birthday')) birthday += 1;
    if (item.occasions.includes('new_year')) newYear += 1;
  }

  return {
    all: items.length,
    birthday,
    new_year: newYear,
  };
}

export function isReservationMine(
  reservation: WishlistReservation | undefined,
  sessionUser: SessionUser | null,
  cancelToken?: string
): boolean {
  if (!reservation) return false;
  if (cancelToken) return true;
  return Boolean(sessionUser && reservation.githubId === sessionUser.githubId);
}

export interface WishlistSummary {
  total: number;
  available: number;
  reserved: number;
  gifted: number;
}

export function summarizeWishlistAvailability(
  items: WishlistItem[],
  reservedIds: ReadonlySet<string>
): WishlistSummary {
  let gifted = 0;
  let reserved = 0;

  for (const item of items) {
    if (item.gifted) {
      gifted += 1;
    } else if (reservedIds.has(item.id)) {
      reserved += 1;
    }
  }

  return {
    total: items.length,
    available: items.length - gifted - reserved,
    reserved,
    gifted,
  };
}
