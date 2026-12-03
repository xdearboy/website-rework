export interface WishlistReservation {
  itemId: string;
  reservedBy: string | null;
  githubId: number | null;
  login: string | null;
  avatarUrl: string | null;
  createdAt: string;
}

export interface CreateReservationResult extends WishlistReservation {
  cancelToken: string;
}

export class AlreadyReservedError extends Error {}
export class ReservationRateLimitError extends Error {}

const CANCEL_TOKENS_STORAGE_KEY = 'wishlist:cancel_tokens';

export async function fetchWishlistReservations(): Promise<WishlistReservation[]> {
  const res = await fetch('/api/wishlist/reservations');
  if (!res.ok) throw new Error(`Failed to fetch wishlist reservations: ${res.status}`);
  const data = (await res.json()) as { reservations: WishlistReservation[] };
  return data.reservations;
}

export async function reserveWishlistItem(
  itemId: string,
  reservedBy?: string
): Promise<CreateReservationResult> {
  const res = await fetch('/api/wishlist/reservations', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      itemId,
      ...(reservedBy?.trim() ? { reservedBy: reservedBy.trim() } : {}),
    }),
  });

  if (res.status === 409) throw new AlreadyReservedError('already reserved');
  if (res.status === 429) throw new ReservationRateLimitError('rate limited');
  if (!res.ok) throw new Error(`Failed to reserve wishlist item: ${res.status}`);

  const created = (await res.json()) as CreateReservationResult;
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('site:wishlist-reserved', { detail: { itemId } }));
  }
  return created;
}

export async function cancelWishlistReservation(
  itemId: string,
  cancelToken?: string
): Promise<void> {
  const res = await fetch(`/api/wishlist/reservations/${encodeURIComponent(itemId)}`, {
    method: 'DELETE',
    headers: cancelToken ? { 'x-cancel-token': cancelToken } : {},
  });

  if (!res.ok) throw new Error(`Failed to cancel reservation: ${res.status}`);
}

export function readStoredCancelTokens(): Record<string, string> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(CANCEL_TOKENS_STORAGE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return Object.fromEntries(
      Object.entries(parsed).filter(
        (entry): entry is [string, string] =>
          typeof entry[0] === 'string' && typeof entry[1] === 'string'
      )
    );
  } catch {
    return {};
  }
}

export function saveStoredCancelToken(itemId: string, token: string): Record<string, string> {
  const next = { ...readStoredCancelTokens(), [itemId]: token };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(CANCEL_TOKENS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage quota / private mode errors
    }
  }
  return next;
}

export function removeStoredCancelToken(itemId: string): Record<string, string> {
  const current = readStoredCancelTokens();
  const { [itemId]: _, ...next } = current;
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(CANCEL_TOKENS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage quota / private mode errors
    }
  }
  return next;
}
