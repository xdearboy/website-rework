import { randomUUID } from 'node:crypto';
import { Elysia, t } from 'elysia';
import {
  LIVE_CHAT_LIMIT,
  LIVE_COOLDOWN_SECONDS,
  type LiveChatMessage,
  type LiveDuelAction,
  type LiveNotifyEvent,
  type LiveOnlineUser,
  type LivePresenceSnapshot,
  type LiveTttAction,
  type SessionUser,
  deleteLiveMessage,
  getLivePresenceSnapshot,
  insertLiveMessage,
  listLiveMessages,
  liveChatCooldownRemaining,
  notifyLiveEvent,
  removeLivePresence,
  subscribeLiveEvents,
  upsertLivePresence,
} from '../db';
import { SESSION_COOKIE, currentUser, isOwner } from '../lib/auth';
import { logError, logWarn } from '../lib/logger';

const MAX_LIVE_MESSAGE_LENGTH = 280;
const PRESENCE_COALESCE_MS = 50;
const CURSOR_BROADCAST_MIN_MS = 45;
const CLICK_BROADCAST_MIN_MS = 120;
const SNOWBALL_BROADCAST_MIN_MS = 280;
const DUEL_BROADCAST_MIN_MS = 150;
const DUEL_ACTIONS: ReadonlySet<LiveDuelAction> = new Set([
  'challenge',
  'accept',
  'commit',
  'reveal',
  'cancel',
]);
const TTT_ACTIONS: ReadonlySet<LiveTttAction> = new Set(['challenge', 'accept', 'move', 'cancel']);
const RPS_CHOICES = new Set<'rock' | 'paper' | 'scissors'>(['rock', 'paper', 'scissors']);

export interface LiveRouteDeps {
  resolveUser: (token: string | undefined) => Promise<SessionUser | null>;
  checkOwner: (user: SessionUser | null) => boolean;
  upsertPresence: (
    connectionId: string,
    clientId: string,
    page: string,
    user: SessionUser | null
  ) => Promise<void>;
  removePresence: (connectionId: string) => Promise<void>;
  getPresence: () => Promise<LivePresenceSnapshot>;
  listMessages: () => Promise<LiveChatMessage[]>;
  cooldownRemaining: (githubId: number) => Promise<number>;
  insertMessage: (message: string, user: SessionUser) => Promise<LiveChatMessage>;
  deleteMessage: (id: number) => Promise<boolean>;
  publishEvent: (event: LiveNotifyEvent) => Promise<void>;
}

interface ClientConnection {
  connectionId: string;
  clientId: string;
  page: string;
  user: SessionUser | null;
  lastCursorAt: number;
  lastClickAt: number;
  lastSnowballAt: number;
  lastDuelAt: number;
  send: (payload: string) => void;
}

type ClientIncomingAction =
  | { type: 'ping'; page?: string }
  | { type: 'chat'; message: string }
  | { type: 'delete'; id: number }
  | { type: 'cursor'; dx: number; ny: number; page?: string }
  | { type: 'click'; dx: number; ny: number; page?: string }
  | { type: 'snowball'; dx: number; ny: number; page?: string }
  | {
      type: 'duel';
      duelId: string;
      action: LiveDuelAction;
      targetId?: string;
      commit?: string;
      choice?: 'rock' | 'paper' | 'scissors';
      nonce?: string;
    }
  | { type: 'ttt'; gameId: string; action: LiveTttAction; index?: number };

export function sanitizeLivePage(raw: unknown): string {
  if (typeof raw !== 'string') return '/';
  const pathname = raw.split('?')[0]?.trim() ?? '/';
  if (!pathname.startsWith('/') || pathname.startsWith('//') || pathname.length > 64) {
    return '/';
  }
  return /^\/[a-z0-9/_-]*$/i.test(pathname) ? pathname : '/';
}

function sanitizeClientId(raw: unknown): string {
  if (typeof raw === 'string' && /^[a-zA-Z0-9_-]{8,64}$/.test(raw)) {
    return raw;
  }
  return randomUUID();
}

function parsePointerPayload(
  obj: Record<string, unknown>,
  type: 'cursor' | 'click' | 'snowball'
): ClientIncomingAction | null {
  if (
    typeof obj.dx !== 'number' ||
    !Number.isFinite(obj.dx) ||
    typeof obj.ny !== 'number' ||
    !Number.isFinite(obj.ny)
  ) {
    return null;
  }
  return {
    type,
    dx: Math.max(-1200, Math.min(1200, Math.round(obj.dx))),
    ny: Math.max(0, Math.min(1, Math.round(obj.ny * 10000) / 10000)),
    page: typeof obj.page === 'string' ? obj.page : undefined,
  };
}

function parseDuelPayload(obj: Record<string, unknown>): ClientIncomingAction | null {
  if (
    typeof obj.duelId !== 'string' ||
    !/^[a-zA-Z0-9_-]{6,40}$/.test(obj.duelId) ||
    typeof obj.action !== 'string' ||
    !DUEL_ACTIONS.has(obj.action as LiveDuelAction)
  ) {
    return null;
  }

  const targetId =
    typeof obj.targetId === 'string' && /^[a-zA-Z0-9_-]{6,64}$/.test(obj.targetId)
      ? obj.targetId
      : undefined;
  const commit =
    typeof obj.commit === 'string' && /^[a-f0-9]{8,64}$/i.test(obj.commit)
      ? obj.commit.toLowerCase()
      : undefined;
  const choice =
    typeof obj.choice === 'string' && RPS_CHOICES.has(obj.choice as 'rock' | 'paper' | 'scissors')
      ? (obj.choice as 'rock' | 'paper' | 'scissors')
      : undefined;
  const nonce =
    typeof obj.nonce === 'string' && /^[a-zA-Z0-9_-]{4,32}$/.test(obj.nonce)
      ? obj.nonce
      : undefined;

  return {
    type: 'duel',
    duelId: obj.duelId,
    action: obj.action as LiveDuelAction,
    targetId,
    commit,
    choice,
    nonce,
  };
}

function parseTttPayload(obj: Record<string, unknown>): ClientIncomingAction | null {
  if (
    typeof obj.gameId !== 'string' ||
    !/^[a-zA-Z0-9_-]{6,40}$/.test(obj.gameId) ||
    typeof obj.action !== 'string' ||
    !TTT_ACTIONS.has(obj.action as LiveTttAction)
  ) {
    return null;
  }

  let index: number | undefined;
  if (obj.action === 'move') {
    if (
      typeof obj.index !== 'number' ||
      !Number.isInteger(obj.index) ||
      obj.index < 0 ||
      obj.index > 8
    ) {
      return null;
    }
    index = obj.index;
  }

  return {
    type: 'ttt',
    gameId: obj.gameId,
    action: obj.action as LiveTttAction,
    index,
  };
}

export function parseClientAction(raw: unknown): ClientIncomingAction | null {
  let candidate: unknown = raw;
  if (typeof raw === 'string') {
    try {
      candidate = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  if (!candidate || typeof candidate !== 'object') return null;

  const obj = candidate as Record<string, unknown>;
  if (obj.type === 'ping') {
    return {
      type: 'ping',
      page: typeof obj.page === 'string' ? obj.page : undefined,
    };
  }
  if (obj.type === 'chat' && typeof obj.message === 'string') {
    return { type: 'chat', message: obj.message };
  }
  if (obj.type === 'delete' && typeof obj.id === 'number' && Number.isInteger(obj.id)) {
    return { type: 'delete', id: obj.id };
  }
  if (obj.type === 'cursor' || obj.type === 'click' || obj.type === 'snowball') {
    return parsePointerPayload(obj, obj.type);
  }
  if (obj.type === 'duel') {
    return parseDuelPayload(obj);
  }
  if (obj.type === 'ttt') {
    return parseTttPayload(obj);
  }
  return null;
}

function createMemoryFallbackStore(): Pick<
  LiveRouteDeps,
  | 'upsertPresence'
  | 'removePresence'
  | 'getPresence'
  | 'listMessages'
  | 'cooldownRemaining'
  | 'insertMessage'
  | 'deleteMessage'
> {
  const presence = new Map<
    string,
    { clientId: string; page: string; user: SessionUser | null; updatedAt: number }
  >();
  const messages: LiveChatMessage[] = [];
  const lastSentAt = new Map<number, number>();
  let nextId = 1;

  return {
    upsertPresence: async (connectionId, clientId, page, user) => {
      presence.set(connectionId, { clientId, page, user, updatedAt: Date.now() });
    },
    removePresence: async (connectionId) => {
      presence.delete(connectionId);
    },
    getPresence: async () => {
      const usersByGithub = new Map<number, LiveOnlineUser>();
      const guests = new Set<string>();
      const sorted = Array.from(presence.values()).sort((a, b) => b.updatedAt - a.updatedAt);

      for (const entry of sorted) {
        if (entry.user) {
          if (!usersByGithub.has(entry.user.githubId)) {
            usersByGithub.set(entry.user.githubId, { ...entry.user, page: entry.page });
          }
        } else {
          guests.add(entry.clientId);
        }
      }

      const users = Array.from(usersByGithub.values());
      return {
        totalOnline: users.length + guests.size,
        guestsCount: guests.size,
        users,
      };
    },
    listMessages: async () => messages.slice(-LIVE_CHAT_LIMIT),
    cooldownRemaining: async (githubId) => {
      const prev = lastSentAt.get(githubId);
      if (!prev) return 0;
      const elapsed = Math.floor((Date.now() - prev) / 1000);
      return Math.max(0, LIVE_COOLDOWN_SECONDS - elapsed);
    },
    insertMessage: async (message, user) => {
      const entry: LiveChatMessage = {
        id: nextId++,
        githubId: user.githubId,
        login: user.login,
        avatarUrl: user.avatarUrl,
        message,
        createdAt: new Date().toISOString(),
      };
      messages.push(entry);
      if (messages.length > LIVE_CHAT_LIMIT) {
        messages.splice(0, messages.length - LIVE_CHAT_LIMIT);
      }
      lastSentAt.set(user.githubId, Date.now());
      return entry;
    },
    deleteMessage: async (id) => {
      const index = messages.findIndex((item) => item.id === id);
      if (index === -1) return false;
      messages.splice(index, 1);
      return true;
    },
  };
}

export function createLiveRoutes(deps: LiveRouteDeps) {
  const sockets = new Map<string, ClientConnection>();
  // Elysia creates a new wrapper for each event. The underlying socket is stable.
  const socketToConnId = new WeakMap<object, string>();
  let presenceTimer: ReturnType<typeof setTimeout> | null = null;

  const broadcastRaw = (payload: string) => {
    for (const client of sockets.values()) {
      try {
        client.send(payload);
      } catch {
        // socket closed before unregistering
      }
    }
  };

  const schedulePresenceBroadcast = () => {
    if (sockets.size === 0 || presenceTimer) return;
    presenceTimer = setTimeout(async () => {
      presenceTimer = null;
      if (sockets.size === 0) return;
      try {
        const presence = await deps.getPresence();
        broadcastRaw(JSON.stringify({ type: 'presence', presence }));
      } catch (err) {
        logError('live-presence-broadcast-failed', err);
      }
    }, PRESENCE_COALESCE_MS);
  };

  const handleNotifyEvent = (event: LiveNotifyEvent) => {
    if (event.type === 'presence') {
      schedulePresenceBroadcast();
      return;
    }
    broadcastRaw(JSON.stringify(event));
  };

  const publishChatMessage = async (
    rawMessage: string,
    user: SessionUser | null
  ): Promise<
    | { ok: true; message: LiveChatMessage }
    | { ok: false; status: number; code: string; error: string; retryAfter?: number }
  > => {
    if (!user) {
      return { ok: false, status: 401, code: 'unauthorized', error: 'sign in with github to chat' };
    }

    const message = rawMessage.trim();
    if (!message || message.length > MAX_LIVE_MESSAGE_LENGTH) {
      return {
        ok: false,
        status: 400,
        code: 'invalid_message',
        error: `message must be 1..${MAX_LIVE_MESSAGE_LENGTH} characters`,
      };
    }

    const retryAfter = await deps.cooldownRemaining(user.githubId);
    if (retryAfter > 0) {
      return { ok: false, status: 429, code: 'rate_limited', error: 'rate limited', retryAfter };
    }

    const created = await deps.insertMessage(message, user);
    await deps.publishEvent({ type: 'message', message: created });
    return { ok: true, message: created };
  };

  const app = new Elysia()
    .get('/api/live/state', async () => {
      const [presence, messages] = await Promise.all([deps.getPresence(), deps.listMessages()]);
      return { presence, messages };
    })
    .post(
      '/api/live/messages',
      async ({ body, cookie, set }) => {
        const user = await deps.resolveUser(cookie[SESSION_COOKIE]?.value as string | undefined);
        const result = await publishChatMessage(body.message, user);
        if (!result.ok) {
          set.status = result.status;
          if (result.retryAfter) {
            set.headers['Retry-After'] = String(result.retryAfter);
          }
          return { error: result.error, retryAfter: result.retryAfter };
        }
        set.status = 201;
        return result.message;
      },
      {
        body: t.Object({
          message: t.String({ minLength: 1, maxLength: MAX_LIVE_MESSAGE_LENGTH }),
        }),
      }
    )
    .delete(
      '/api/live/messages/:id',
      async ({ params, cookie, set }) => {
        const user = await deps.resolveUser(cookie[SESSION_COOKIE]?.value as string | undefined);
        if (!deps.checkOwner(user)) {
          set.status = user ? 403 : 401;
          return { error: 'only the site owner can delete messages' };
        }

        if (!(await deps.deleteMessage(params.id))) {
          set.status = 404;
          return { error: 'message not found' };
        }

        await deps.publishEvent({ type: 'delete', id: params.id });
        return { ok: true };
      },
      { params: t.Object({ id: t.Integer() }) }
    )
    .ws('/api/live', {
      async open(ws) {
        const connectionId = randomUUID();
        const url = new URL(ws.data.request.url);
        const page = sanitizeLivePage(url.searchParams.get('page'));
        const clientId = sanitizeClientId(url.searchParams.get('clientId'));
        const sessionToken = ws.data.cookie[SESSION_COOKIE]?.value as string | undefined;

        let user: SessionUser | null = null;
        try {
          user = await deps.resolveUser(sessionToken);
          await deps.upsertPresence(connectionId, clientId, page, user);
        } catch (err) {
          logError('live-ws-open-failed', err);
        }

        socketToConnId.set(ws.raw, connectionId);
        sockets.set(connectionId, {
          connectionId,
          clientId,
          page,
          user,
          lastCursorAt: 0,
          lastClickAt: 0,
          lastSnowballAt: 0,
          lastDuelAt: 0,
          send: (payload) => ws.send(payload),
        });

        try {
          const [presence, messages] = await Promise.all([deps.getPresence(), deps.listMessages()]);
          ws.send(
            JSON.stringify({
              type: 'init',
              self: user,
              selfClientId: clientId,
              isOwner: deps.checkOwner(user),
              presence,
              messages,
            })
          );
          await deps.publishEvent({ type: 'presence' });
        } catch (err) {
          logError('live-ws-init-failed', err);
        }
      },
      async message(ws, raw) {
        const connectionId = socketToConnId.get(ws.raw);
        const client = connectionId ? sockets.get(connectionId) : undefined;
        if (!client) return;

        const action = parseClientAction(raw);
        if (!action) return;

        if (action.type === 'ping') {
          const nextPage = action.page ? sanitizeLivePage(action.page) : client.page;
          const pageChanged = nextPage !== client.page;
          client.page = nextPage;
          try {
            await deps.upsertPresence(client.connectionId, client.clientId, nextPage, client.user);
            if (pageChanged) {
              await deps.publishEvent({ type: 'presence' });
            }
          } catch (err) {
            logWarn('live-ws-ping-failed', { error: String(err) });
          }
          return;
        }

        if (action.type === 'chat') {
          try {
            const result = await publishChatMessage(action.message, client.user);
            if (!result.ok) {
              ws.send(
                JSON.stringify({
                  type: 'error',
                  code: result.code,
                  message: result.error,
                  retryAfter: result.retryAfter,
                })
              );
            }
          } catch (err) {
            logError('live-ws-chat-failed', err);
          }
          return;
        }

        if (action.type === 'delete') {
          if (!deps.checkOwner(client.user)) return;
          try {
            if (await deps.deleteMessage(action.id)) {
              await deps.publishEvent({ type: 'delete', id: action.id });
            }
          } catch (err) {
            logError('live-ws-delete-failed', err);
          }
          return;
        }

        if (action.type === 'cursor' || action.type === 'click' || action.type === 'snowball') {
          const now = Date.now();
          const minInterval =
            action.type === 'snowball'
              ? SNOWBALL_BROADCAST_MIN_MS
              : action.type === 'click'
                ? CLICK_BROADCAST_MIN_MS
                : CURSOR_BROADCAST_MIN_MS;
          const lastAt =
            action.type === 'snowball'
              ? client.lastSnowballAt
              : action.type === 'click'
                ? client.lastClickAt
                : client.lastCursorAt;
          if (now - lastAt < minInterval) return;

          if (action.type === 'snowball') {
            client.lastSnowballAt = now;
          } else if (action.type === 'click') {
            client.lastClickAt = now;
          } else {
            client.lastCursorAt = now;
          }

          const pointerPage = action.page ? sanitizeLivePage(action.page) : client.page;
          const baseCursor = {
            cursorId: client.clientId,
            label: client.user ? `@${client.user.login}` : 'guest',
            avatarUrl: client.user?.avatarUrl ?? null,
            page: pointerPage,
            dx: action.dx,
            ny: action.ny,
          };
          const eventPayload: LiveNotifyEvent =
            action.type === 'snowball'
              ? { type: 'snowball', snowball: { ...baseCursor, ballId: randomUUID() } }
              : action.type === 'click'
                ? { type: 'click', click: { ...baseCursor, clickId: randomUUID() } }
                : { type: 'cursor', cursor: baseCursor };
          try {
            await deps.publishEvent(eventPayload);
          } catch {
            // ignore transient cursor broadcast errors
          }
          return;
        }

        if (action.type === 'duel' || action.type === 'ttt') {
          const now = Date.now();
          if (now - client.lastDuelAt < DUEL_BROADCAST_MIN_MS) return;
          client.lastDuelAt = now;
          const senderLabel = client.user ? `@${client.user.login}` : 'guest';
          try {
            if (action.type === 'duel') {
              await deps.publishEvent({
                type: 'duel',
                duel: {
                  duelId: action.duelId,
                  action: action.action,
                  senderId: client.clientId,
                  senderLabel,
                  targetId: action.targetId,
                  commit: action.commit,
                  choice: action.choice,
                  nonce: action.nonce,
                },
              });
            } else {
              await deps.publishEvent({
                type: 'ttt',
                ttt: {
                  gameId: action.gameId,
                  action: action.action,
                  senderId: client.clientId,
                  senderLabel,
                  index: action.index,
                },
              });
            }
          } catch {
            // ignore transient duel broadcast errors
          }
        }
      },
      async close(ws) {
        const connectionId = socketToConnId.get(ws.raw);
        if (!connectionId) return;
        socketToConnId.delete(ws.raw);
        sockets.delete(connectionId);
        try {
          await deps.removePresence(connectionId);
          await deps.publishEvent({ type: 'presence' });
        } catch (err) {
          logWarn('live-ws-close-failed', { error: String(err) });
        }
      },
    });

  return { app, handleNotifyEvent };
}

let unlistenLiveEvents: (() => Promise<void>) | null = null;
let prodHandler: ((event: LiveNotifyEvent) => void) | null = null;

function createDefaultLiveRoutes() {
  const hasDatabase = Boolean(process.env.DATABASE_URL);
  const memoryStore = hasDatabase ? null : createMemoryFallbackStore();

  const { app, handleNotifyEvent } = createLiveRoutes({
    resolveUser: currentUser,
    checkOwner: isOwner,
    upsertPresence: memoryStore ? memoryStore.upsertPresence : upsertLivePresence,
    removePresence: memoryStore ? memoryStore.removePresence : removeLivePresence,
    getPresence: memoryStore ? memoryStore.getPresence : getLivePresenceSnapshot,
    listMessages: memoryStore ? memoryStore.listMessages : () => listLiveMessages(),
    cooldownRemaining: memoryStore ? memoryStore.cooldownRemaining : liveChatCooldownRemaining,
    insertMessage: memoryStore ? memoryStore.insertMessage : insertLiveMessage,
    deleteMessage: memoryStore ? memoryStore.deleteMessage : deleteLiveMessage,
    publishEvent: async (event) => {
      if (hasDatabase) {
        await notifyLiveEvent(event);
      } else {
        handleNotifyEvent(event);
      }
    },
  });

  prodHandler = handleNotifyEvent;
  return app;
}

export async function startLiveEventListener(): Promise<void> {
  if (!process.env.DATABASE_URL || unlistenLiveEvents || !prodHandler) return;
  try {
    const handler = prodHandler;
    unlistenLiveEvents = await subscribeLiveEvents(handler);
  } catch (err) {
    logError('live-listener-start-failed', err);
  }
}

export async function stopLiveEventListener(): Promise<void> {
  if (!unlistenLiveEvents) return;
  try {
    await unlistenLiveEvents();
  } catch {
    // ignore listener cleanup errors on shutdown
  } finally {
    unlistenLiveEvents = null;
  }
}

export const liveRoutes = createDefaultLiveRoutes();
