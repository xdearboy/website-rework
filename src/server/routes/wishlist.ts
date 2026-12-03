import { timingSafeEqual } from 'node:crypto';
import { Elysia, t } from 'elysia';
import { wishlistItems } from '../../features/wishlist/data';
import {
  countRecentWishlistReservationsByIp,
  deleteWishlistReservation,
  getWishlistReservationAuth,
  listWishlistReservations,
  reserveWishlistItem,
} from '../db';
import { SESSION_COOKIE, currentUser, isOwner, randomToken } from '../lib/auth';
import { clientIp } from '../lib/client-ip';

const KNOWN_WISHLIST_IDS = new Set(wishlistItems.map((item) => item.id));
const MAX_RESERVATIONS_PER_HOUR = 10;

export interface WishlistRouteDeps {
  listReservations: typeof listWishlistReservations;
  countRecentByIp: typeof countRecentWishlistReservationsByIp;
  reserveItem: typeof reserveWishlistItem;
  getReservationAuth: typeof getWishlistReservationAuth;
  deleteReservation: typeof deleteWishlistReservation;
  getCurrentUser: typeof currentUser;
  checkOwner: typeof isOwner;
  generateToken: typeof randomToken;
}

const defaultDeps: WishlistRouteDeps = {
  listReservations: listWishlistReservations,
  countRecentByIp: countRecentWishlistReservationsByIp,
  reserveItem: reserveWishlistItem,
  getReservationAuth: getWishlistReservationAuth,
  deleteReservation: deleteWishlistReservation,
  getCurrentUser: currentUser,
  checkOwner: isOwner,
  generateToken: randomToken,
};

function tokensMatch(stored: string, provided: string): boolean {
  const a = Buffer.from(stored, 'utf8');
  const b = Buffer.from(provided, 'utf8');
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export function createWishlistRoutes(deps: WishlistRouteDeps = defaultDeps) {
  return new Elysia()
    .get('/api/wishlist/reservations', async () => ({
      reservations: await deps.listReservations(),
    }))
    .post(
      '/api/wishlist/reservations',
      async ({ body, headers, cookie, set }) => {
        if (!KNOWN_WISHLIST_IDS.has(body.itemId)) {
          set.status = 404;
          return { error: 'item not found' };
        }

        const ip = clientIp(headers);
        if ((await deps.countRecentByIp(ip)) >= MAX_RESERVATIONS_PER_HOUR) {
          set.status = 429;
          return { error: 'too many reservations, try again later' };
        }

        const user = await deps.getCurrentUser(cookie[SESSION_COOKIE]?.value as string | undefined);
        const reservedBy = user ? user.login : body.reservedBy?.trim() || null;
        const cancelToken = deps.generateToken();
        const reservation = await deps.reserveItem(body.itemId, reservedBy, user, cancelToken, ip);

        if (!reservation) {
          set.status = 409;
          return { error: 'item already reserved' };
        }

        set.status = 201;
        return { ...reservation, cancelToken };
      },
      {
        body: t.Object({
          itemId: t.String({ minLength: 1, maxLength: 64 }),
          reservedBy: t.Optional(t.String({ maxLength: 40 })),
        }),
      }
    )
    .delete(
      '/api/wishlist/reservations/:itemId',
      async ({ params, headers, cookie, set }) => {
        if (!KNOWN_WISHLIST_IDS.has(params.itemId)) {
          set.status = 404;
          return { error: 'item not found' };
        }

        const auth = await deps.getReservationAuth(params.itemId);
        if (!auth) {
          set.status = 404;
          return { error: 'reservation not found' };
        }

        const user = await deps.getCurrentUser(cookie[SESSION_COOKIE]?.value as string | undefined);
        const providedToken = headers['x-cancel-token'] ?? '';
        const isReserverGithub = Boolean(
          user && auth.githubId !== null && user.githubId === auth.githubId
        );

        if (
          !deps.checkOwner(user) &&
          !isReserverGithub &&
          !tokensMatch(auth.cancelToken, providedToken)
        ) {
          set.status = 403;
          return { error: 'invalid cancel token' };
        }

        await deps.deleteReservation(params.itemId);
        return { ok: true };
      },
      { params: t.Object({ itemId: t.String({ minLength: 1, maxLength: 64 }) }) }
    );
}

export const wishlistRoutes = createWishlistRoutes();
