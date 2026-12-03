import { and, count, desc, eq, gt, sql } from 'drizzle-orm';
import { db } from './client';
import { wishlistReservations } from './schema';
import type { SessionUser } from './sessions';

export interface WishlistReservation {
  itemId: string;
  reservedBy: string | null;
  githubId: number | null;
  login: string | null;
  avatarUrl: string | null;
  createdAt: string;
}

const WISHLIST_RESERVATION_WINDOW_MINUTES = 60;

const RESERVATION_FIELDS = {
  itemId: wishlistReservations.itemId,
  reservedBy: wishlistReservations.reservedBy,
  githubId: wishlistReservations.githubId,
  login: wishlistReservations.login,
  avatarUrl: wishlistReservations.avatarUrl,
  createdAt: wishlistReservations.createdAt,
};

function toWishlistReservation(row: {
  itemId: string;
  reservedBy: string | null;
  githubId: number | null;
  login: string | null;
  avatarUrl: string | null;
  createdAt: Date;
}): WishlistReservation {
  return {
    itemId: row.itemId,
    reservedBy: row.reservedBy,
    githubId: row.githubId,
    login: row.login,
    avatarUrl: row.avatarUrl,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function listWishlistReservations(): Promise<WishlistReservation[]> {
  const rows = await db
    .select(RESERVATION_FIELDS)
    .from(wishlistReservations)
    .orderBy(desc(wishlistReservations.createdAt));

  return rows.map(toWishlistReservation);
}

export async function countRecentWishlistReservationsByIp(ip: string): Promise<number> {
  const [row] = await db
    .select({ total: count() })
    .from(wishlistReservations)
    .where(
      and(
        eq(wishlistReservations.ip, ip),
        gt(
          wishlistReservations.createdAt,
          sql`now() - ${WISHLIST_RESERVATION_WINDOW_MINUTES} * interval '1 minute'`
        )
      )
    );

  return Number(row?.total ?? 0);
}

export async function reserveWishlistItem(
  itemId: string,
  reservedBy: string | null,
  author: SessionUser | null,
  cancelToken: string,
  ip: string
): Promise<WishlistReservation | null> {
  const rows = await db
    .insert(wishlistReservations)
    .values({
      itemId,
      reservedBy,
      githubId: author?.githubId ?? null,
      login: author?.login ?? null,
      avatarUrl: author?.avatarUrl ?? null,
      cancelToken,
      ip,
    })
    .onConflictDoNothing({ target: wishlistReservations.itemId })
    .returning(RESERVATION_FIELDS);

  return rows[0] ? toWishlistReservation(rows[0]) : null;
}

export async function getWishlistReservationAuth(
  itemId: string
): Promise<{ cancelToken: string; githubId: number | null } | null> {
  const [row] = await db
    .select({
      cancelToken: wishlistReservations.cancelToken,
      githubId: wishlistReservations.githubId,
    })
    .from(wishlistReservations)
    .where(eq(wishlistReservations.itemId, itemId))
    .limit(1);

  return row ?? null;
}

export async function deleteWishlistReservation(itemId: string): Promise<boolean> {
  const rows = await db
    .delete(wishlistReservations)
    .where(eq(wishlistReservations.itemId, itemId))
    .returning({ itemId: wishlistReservations.itemId });

  return rows.length > 0;
}
