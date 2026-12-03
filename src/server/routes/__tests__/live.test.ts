// @vitest-environment node
import { Elysia } from 'elysia';
import { beforeEach, describe, expect, it } from 'vitest';
import { sanitizeOAuthNext } from '../../lib/auth';
import { type LiveRouteDeps, createLiveRoutes, parseClientAction, sanitizeLivePage } from '../live';

const OWNER = { githubId: 105206420, login: 'xdearboy', avatarUrl: 'https://avatars/1' };
const GUEST = { githubId: 999001, login: 'someguest', avatarUrl: 'https://avatars/2' };

function createTestLiveApp() {
  let cooldown = 0;
  let nextId = 1;
  const messages: Array<{
    id: number;
    githubId: number;
    login: string;
    avatarUrl: string;
    message: string;
    createdAt: string;
  }> = [];
  const published: unknown[] = [];

  const deps: LiveRouteDeps = {
    resolveUser: async (token) => {
      if (token === 'ownertoken') return OWNER;
      if (token === 'guesttoken') return GUEST;
      return null;
    },
    checkOwner: (user) => user?.githubId === OWNER.githubId,
    upsertPresence: async () => {},
    removePresence: async () => {},
    getPresence: async () => ({
      totalOnline: 2,
      guestsCount: 1,
      users: [{ ...GUEST, page: '/wishlist' }],
    }),
    listMessages: async () => messages,
    cooldownRemaining: async () => cooldown,
    insertMessage: async (message, user) => {
      const entry = {
        id: nextId++,
        githubId: user.githubId,
        login: user.login,
        avatarUrl: user.avatarUrl,
        message,
        createdAt: '2026-12-03T18:00:00.000Z',
      };
      messages.push(entry);
      return entry;
    },
    deleteMessage: async (id) => {
      const idx = messages.findIndex((item) => item.id === id);
      if (idx === -1) return false;
      messages.splice(idx, 1);
      return true;
    },
    publishEvent: async (event) => {
      published.push(event);
    },
  };

  const { app } = createLiveRoutes(deps);
  return {
    app: new Elysia().use(app),
    published,
    setCooldown: (seconds: number) => {
      cooldown = seconds;
    },
  };
}

describe('live routes', () => {
  let ctx: ReturnType<typeof createTestLiveApp>;

  beforeEach(() => {
    ctx = createTestLiveApp();
  });

  it('returns current presence and messages on /api/live/state', async () => {
    const res = await ctx.app.handle(new Request('https://d3vo.ru/api/live/state'));
    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toMatchObject({
      presence: {
        totalOnline: 2,
        guestsCount: 1,
        users: [{ login: 'someguest', page: '/wishlist' }],
      },
      messages: [],
    });
  });

  it('rejects chat posts without a valid github session', async () => {
    const res = await ctx.app.handle(
      new Request('https://d3vo.ru/api/live/messages', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ message: 'hi' }),
      })
    );
    expect(res.status).toBe(401);
  });

  it('lets a signed-in user post and publishes notify event', async () => {
    const res = await ctx.app.handle(
      new Request('https://d3vo.ru/api/live/messages', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: 'session=guesttoken',
        },
        body: JSON.stringify({ message: '  hello world  ' }),
      })
    );
    expect(res.status).toBe(201);
    await expect(res.json()).resolves.toMatchObject({
      login: 'someguest',
      message: 'hello world',
    });
    expect(ctx.published).toHaveLength(1);
  });

  it('enforces cooldown with 429 retryAfter', async () => {
    ctx.setCooldown(4);
    const res = await ctx.app.handle(
      new Request('https://d3vo.ru/api/live/messages', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: 'session=guesttoken',
        },
        body: JSON.stringify({ message: 'spam' }),
      })
    );
    expect(res.status).toBe(429);
    expect(res.headers.get('retry-after')).toBe('4');
  });

  it('restricts deletion to owner only', async () => {
    await ctx.app.handle(
      new Request('https://d3vo.ru/api/live/messages', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: 'session=guesttoken',
        },
        body: JSON.stringify({ message: 'remove me' }),
      })
    );

    const guestDel = await ctx.app.handle(
      new Request('https://d3vo.ru/api/live/messages/1', {
        method: 'DELETE',
        headers: { cookie: 'session=guesttoken' },
      })
    );
    expect(guestDel.status).toBe(403);

    const ownerDel = await ctx.app.handle(
      new Request('https://d3vo.ru/api/live/messages/1', {
        method: 'DELETE',
        headers: { cookie: 'session=ownertoken' },
      })
    );
    expect(ownerDel.status).toBe(200);
  });

  it('sanitizes live pages, cursor payloads, and extended OAuth next routes', () => {
    expect(sanitizeLivePage('/wishlist?occasion=birthday')).toBe('/wishlist');
    expect(sanitizeLivePage('//evil.com')).toBe('/');
    expect(
      parseClientAction({ type: 'cursor', dx: 184.6, ny: 0.43219, page: '/wishlist' })
    ).toEqual({
      type: 'cursor',
      dx: 185,
      ny: 0.4322,
      page: '/wishlist',
    });
    expect(parseClientAction({ type: 'cursor', dx: -9999, ny: 1.5 })).toEqual({
      type: 'cursor',
      dx: -1200,
      ny: 1,
      page: undefined,
    });
    expect(parseClientAction({ type: 'click', dx: 42.2, ny: 0.25, page: '/blog' })).toEqual({
      type: 'click',
      dx: 42,
      ny: 0.25,
      page: '/blog',
    });
    expect(
      parseClientAction({
        type: 'duel',
        duelId: 'duel_12345',
        action: 'commit',
        commit: 'deadbeef01',
      })
    ).toEqual({
      type: 'duel',
      duelId: 'duel_12345',
      action: 'commit',
      targetId: undefined,
      commit: 'deadbeef01',
      choice: undefined,
      nonce: undefined,
    });
    expect(
      parseClientAction({
        type: 'snowball',
        dx: -80,
        ny: 0.65,
        page: '/',
      })
    ).toEqual({
      type: 'snowball',
      dx: -80,
      ny: 0.65,
      page: '/',
    });
    expect(
      parseClientAction({
        type: 'ttt',
        gameId: 'ttt_12345',
        action: 'move',
        index: 4,
      })
    ).toEqual({
      type: 'ttt',
      gameId: 'ttt_12345',
      action: 'move',
      index: 4,
    });
    expect(parseClientAction({ type: 'ttt', gameId: 'ttt_12345', action: 'move', index: 99 })).toBe(
      null
    );
    expect(sanitizeOAuthNext('/')).toBe('/');
    expect(sanitizeOAuthNext('/blog/prompp')).toBe('/blog/prompp');
    expect(sanitizeOAuthNext('https://evil.com')).toBe('/guestbook');
  });
});
