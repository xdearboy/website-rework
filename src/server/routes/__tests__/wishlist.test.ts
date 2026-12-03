// @vitest-environment node
import { Elysia } from 'elysia';
import { beforeEach, describe, expect, it } from 'vitest';
import { sanitizeOAuthNext } from '../../lib/auth';
import { type WishlistRouteDeps, createWishlistRoutes } from '../wishlist';

const OWNER = { githubId: 105206420, login: 'xdearboy', avatarUrl: 'https://avatars/1' };
const GUEST = { githubId: 999001, login: 'someguest', avatarUrl: 'https://avatars/2' };
const OTHER_GUEST = { githubId: 999002, login: 'otherguest', avatarUrl: 'https://avatars/3' };

interface StoredReservation {
  itemId: string;
  reservedBy: string | null;
  githubId: number | null;
  login: string | null;
  avatarUrl: string | null;
  cancelToken: string;
  createdAt: string;
}

function createTestApp() {
  const store = new Map<string, StoredReservation>();
  let recentCount = 0;

  const deps: WishlistRouteDeps = {
    listReservations: async () =>
      Array.from(store.values()).map(
        ({ itemId, reservedBy, githubId, login, avatarUrl, createdAt }) => ({
          itemId,
          reservedBy,
          githubId,
          login,
          avatarUrl,
          createdAt,
        })
      ),
    countRecentByIp: async () => recentCount,
    reserveItem: async (itemId, reservedBy, author, cancelToken) => {
      if (store.has(itemId)) return null;
      const entry: StoredReservation = {
        itemId,
        reservedBy,
        githubId: author?.githubId ?? null,
        login: author?.login ?? null,
        avatarUrl: author?.avatarUrl ?? null,
        cancelToken,
        createdAt: '2026-12-03T10:00:00.000Z',
      };
      store.set(itemId, entry);
      return {
        itemId,
        reservedBy,
        githubId: entry.githubId,
        login: entry.login,
        avatarUrl: entry.avatarUrl,
        createdAt: entry.createdAt,
      };
    },
    getReservationAuth: async (itemId) => {
      const entry = store.get(itemId);
      if (!entry) return null;
      return { cancelToken: entry.cancelToken, githubId: entry.githubId };
    },
    deleteReservation: async (itemId) => store.delete(itemId),
    getCurrentUser: async (token) => {
      if (token === 'ownertoken') return OWNER;
      if (token === 'guesttoken') return GUEST;
      if (token === 'othertoken') return OTHER_GUEST;
      return null;
    },
    checkOwner: (user) => user?.githubId === OWNER.githubId,
    generateToken: () => 'secret-cancel-token',
  };

  const app = new Elysia().use(createWishlistRoutes(deps));
  return {
    app,
    setRecentCount: (value: number) => {
      recentCount = value;
    },
  };
}

describe('wishlist routes (hybrid auth)', () => {
  let app: ReturnType<typeof createTestApp>['app'];
  let setRecentCount: (value: number) => void;

  beforeEach(() => {
    const setup = createTestApp();
    app = setup.app;
    setRecentCount = setup.setRecentCount;
  });

  const reserve = (body: unknown, session?: string) =>
    new Request('https://d3vo.ru/api/wishlist/reservations', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...(session ? { cookie: `session=${session}` } : {}),
      },
      body: JSON.stringify(body),
    });

  const cancel = (itemId: string, opts?: { cancelToken?: string; session?: string }) =>
    new Request(`https://d3vo.ru/api/wishlist/reservations/${itemId}`, {
      method: 'DELETE',
      headers: {
        ...(opts?.cancelToken ? { 'x-cancel-token': opts.cancelToken } : {}),
        ...(opts?.session ? { cookie: `session=${opts.session}` } : {}),
      },
    });

  it('lists reservations without leaking cancel tokens', async () => {
    await app.handle(reserve({ itemId: 'yubikey', reservedBy: 'alex' }));
    const res = await app.handle(new Request('https://d3vo.ru/api/wishlist/reservations'));

    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({
      reservations: [
        {
          itemId: 'yubikey',
          reservedBy: 'alex',
          githubId: null,
          login: null,
          avatarUrl: null,
          createdAt: '2026-12-03T10:00:00.000Z',
        },
      ],
    });
  });

  it('reserves anonymously with trimmed name and returns a cancel token', async () => {
    const res = await app.handle(reserve({ itemId: 'fuji-xe5', reservedBy: '  ivan  ' }));

    expect(res.status).toBe(201);
    await expect(res.json()).resolves.toEqual({
      itemId: 'fuji-xe5',
      reservedBy: 'ivan',
      githubId: null,
      login: null,
      avatarUrl: null,
      createdAt: '2026-12-03T10:00:00.000Z',
      cancelToken: 'secret-cancel-token',
    });
  });

  it('attaches github identity when signed in and lets the user cancel from any device', async () => {
    const created = await app.handle(
      reserve({ itemId: 'yubikey', reservedBy: 'spoofed' }, 'guesttoken')
    );
    expect(created.status).toBe(201);
    await expect(created.json()).resolves.toMatchObject({
      itemId: 'yubikey',
      reservedBy: 'someguest',
      githubId: GUEST.githubId,
      login: 'someguest',
      avatarUrl: GUEST.avatarUrl,
    });

    const forbiddenOther = await app.handle(cancel('yubikey', { session: 'othertoken' }));
    expect(forbiddenOther.status).toBe(403);

    const allowedSelf = await app.handle(cancel('yubikey', { session: 'guesttoken' }));
    expect(allowedSelf.status).toBe(200);
  });

  it('returns 404 when reserving an unknown item', async () => {
    const res = await app.handle(reserve({ itemId: 'non-existent' }));
    expect(res.status).toBe(404);
  });

  it('returns 409 when reserving an already reserved item', async () => {
    await app.handle(reserve({ itemId: 'moza-r5' }));
    const res = await app.handle(reserve({ itemId: 'moza-r5' }));

    expect(res.status).toBe(409);
  });

  it('returns 429 when IP reservation limit is reached', async () => {
    setRecentCount(10);
    const res = await app.handle(reserve({ itemId: 'moza-r5' }));

    expect(res.status).toBe(429);
  });

  it('rejects reservedBy over 40 characters', async () => {
    const res = await app.handle(reserve({ itemId: 'yubikey', reservedBy: 'a'.repeat(41) }));
    expect(res.status).toBe(422);
  });

  it('lets an anonymous reserver cancel using the cancel token', async () => {
    await app.handle(reserve({ itemId: 'yubikey' }));
    const res = await app.handle(cancel('yubikey', { cancelToken: 'secret-cancel-token' }));

    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({ ok: true });
  });

  it('forbids cancellation with an invalid token or unrelated guest session', async () => {
    await app.handle(reserve({ itemId: 'yubikey' }));
    const badToken = await app.handle(cancel('yubikey', { cancelToken: 'wrong' }));
    const guestAttempt = await app.handle(cancel('yubikey', { session: 'guesttoken' }));

    expect(badToken.status).toBe(403);
    expect(guestAttempt.status).toBe(403);
  });

  it('lets the site owner cancel any reservation', async () => {
    await app.handle(reserve({ itemId: 'yubikey' }));
    const res = await app.handle(cancel('yubikey', { session: 'ownertoken' }));

    expect(res.status).toBe(200);
  });

  it('returns 404 when cancelling an unreserved or unknown item', async () => {
    const unreserved = await app.handle(cancel('yubikey', { session: 'ownertoken' }));
    const unknown = await app.handle(cancel('nope', { session: 'ownertoken' }));

    expect(unreserved.status).toBe(404);
    expect(unknown.status).toBe(404);
  });

  it('sanitizes oauth next redirects strictly to allowlisted routes', () => {
    expect(sanitizeOAuthNext(undefined)).toBe('/guestbook');
    expect(sanitizeOAuthNext('/wishlist')).toBe('/wishlist');
    expect(sanitizeOAuthNext('/wishlist?occasion=birthday')).toBe('/wishlist?occasion=birthday');
    expect(sanitizeOAuthNext('https://evil.com')).toBe('/guestbook');
    expect(sanitizeOAuthNext('//evil.com')).toBe('/guestbook');
    expect(sanitizeOAuthNext('/wishlist/../../etc')).toBe('/guestbook');
  });
});
