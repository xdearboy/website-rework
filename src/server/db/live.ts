import { desc, eq, gt, sql as rawSql } from 'drizzle-orm';
import { db, sql } from './client';
import { liveMessages, livePresence } from './schema';
import type { SessionUser } from './sessions';

export const LIVE_CHANNEL = 'live_events';
export const PRESENCE_TTL_SECONDS = 45;
export const LIVE_CHAT_LIMIT = 50;
export const LIVE_COOLDOWN_SECONDS = 5;

export interface LiveOnlineUser {
  githubId: number;
  login: string;
  avatarUrl: string;
  page: string;
}

export interface LivePresenceSnapshot {
  totalOnline: number;
  guestsCount: number;
  users: LiveOnlineUser[];
}

export interface LiveChatMessage {
  id: number;
  githubId: number;
  login: string;
  avatarUrl: string;
  message: string;
  createdAt: string;
}

export interface LiveCursor {
  cursorId: string;
  label: string;
  avatarUrl: string | null;
  page: string;
  dx: number;
  ny: number;
}

export interface LiveClick extends LiveCursor {
  clickId: string;
}

export type LiveDuelAction = 'challenge' | 'accept' | 'commit' | 'reveal' | 'cancel';

export interface LiveDuelEvent {
  duelId: string;
  action: LiveDuelAction;
  senderId: string;
  senderLabel: string;
  targetId?: string;
  commit?: string;
  choice?: 'rock' | 'paper' | 'scissors';
  nonce?: string;
}

export interface LiveSnowball extends LiveCursor {
  ballId: string;
}

export type LiveTttAction = 'challenge' | 'accept' | 'move' | 'cancel';

export interface LiveTttEvent {
  gameId: string;
  action: LiveTttAction;
  senderId: string;
  senderLabel: string;
  index?: number;
}

export type LiveNotifyEvent =
  | { type: 'presence' }
  | { type: 'message'; message: LiveChatMessage }
  | { type: 'delete'; id: number }
  | { type: 'cursor'; cursor: LiveCursor }
  | { type: 'click'; click: LiveClick }
  | { type: 'snowball'; snowball: LiveSnowball }
  | { type: 'duel'; duel: LiveDuelEvent }
  | { type: 'ttt'; ttt: LiveTttEvent };

const MESSAGE_FIELDS = {
  id: liveMessages.id,
  githubId: liveMessages.githubId,
  login: liveMessages.login,
  avatarUrl: liveMessages.avatarUrl,
  message: liveMessages.message,
  createdAt: liveMessages.createdAt,
};

function toLiveMessage(row: {
  id: number;
  githubId: number;
  login: string;
  avatarUrl: string;
  message: string;
  createdAt: Date;
}): LiveChatMessage {
  return {
    id: row.id,
    githubId: row.githubId,
    login: row.login,
    avatarUrl: row.avatarUrl,
    message: row.message,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function upsertLivePresence(
  connectionId: string,
  clientId: string,
  page: string,
  user: SessionUser | null
): Promise<void> {
  await db
    .insert(livePresence)
    .values({
      connectionId,
      clientId,
      githubId: user?.githubId ?? null,
      login: user?.login ?? null,
      avatarUrl: user?.avatarUrl ?? null,
      page,
      lastSeenAt: rawSql`now()`,
    })
    .onConflictDoUpdate({
      target: livePresence.connectionId,
      set: {
        clientId,
        githubId: user?.githubId ?? null,
        login: user?.login ?? null,
        avatarUrl: user?.avatarUrl ?? null,
        page,
        lastSeenAt: rawSql`now()`,
      },
    });
}

export async function removeLivePresence(connectionId: string): Promise<void> {
  await db.delete(livePresence).where(eq(livePresence.connectionId, connectionId));
}

export async function pruneExpiredLivePresence(): Promise<void> {
  await db
    .delete(livePresence)
    .where(
      rawSql`${livePresence.lastSeenAt} <= now() - ${PRESENCE_TTL_SECONDS} * interval '1 second'`
    );
}

export async function getLivePresenceSnapshot(): Promise<LivePresenceSnapshot> {
  const rows = await db
    .select({
      clientId: livePresence.clientId,
      githubId: livePresence.githubId,
      login: livePresence.login,
      avatarUrl: livePresence.avatarUrl,
      page: livePresence.page,
    })
    .from(livePresence)
    .where(
      gt(livePresence.lastSeenAt, rawSql`now() - ${PRESENCE_TTL_SECONDS} * interval '1 second'`)
    )
    .orderBy(desc(livePresence.lastSeenAt));

  const usersByGithub = new Map<number, LiveOnlineUser>();
  const guestClientIds = new Set<string>();

  for (const row of rows) {
    if (row.githubId !== null && row.login && row.avatarUrl) {
      if (!usersByGithub.has(row.githubId)) {
        usersByGithub.set(row.githubId, {
          githubId: row.githubId,
          login: row.login,
          avatarUrl: row.avatarUrl,
          page: row.page,
        });
      }
    } else {
      guestClientIds.add(row.clientId);
    }
  }

  const users = Array.from(usersByGithub.values());
  return {
    totalOnline: users.length + guestClientIds.size,
    guestsCount: guestClientIds.size,
    users,
  };
}

export async function listLiveMessages(limit = LIVE_CHAT_LIMIT): Promise<LiveChatMessage[]> {
  const rows = await db
    .select(MESSAGE_FIELDS)
    .from(liveMessages)
    .orderBy(desc(liveMessages.id))
    .limit(limit);

  return rows.reverse().map(toLiveMessage);
}

export async function liveChatCooldownRemaining(githubId: number): Promise<number> {
  const [row] = await db
    .select({
      sinceLast: rawSql<
        number | null
      >`EXTRACT(EPOCH FROM (now() - max(${liveMessages.createdAt})))::int`,
    })
    .from(liveMessages)
    .where(eq(liveMessages.githubId, githubId));

  if (!row || row.sinceLast === null) return 0;
  return Math.max(0, LIVE_COOLDOWN_SECONDS - row.sinceLast);
}

export async function insertLiveMessage(
  message: string,
  user: SessionUser
): Promise<LiveChatMessage> {
  const [row] = await db
    .insert(liveMessages)
    .values({
      githubId: user.githubId,
      login: user.login,
      avatarUrl: user.avatarUrl,
      message,
    })
    .returning(MESSAGE_FIELDS);

  return toLiveMessage(row);
}

export async function deleteLiveMessage(id: number): Promise<boolean> {
  const deleted = await db
    .delete(liveMessages)
    .where(eq(liveMessages.id, id))
    .returning({ id: liveMessages.id });

  return deleted.length > 0;
}

export async function notifyLiveEvent(event: LiveNotifyEvent): Promise<void> {
  await sql.notify(LIVE_CHANNEL, JSON.stringify(event));
}

export async function subscribeLiveEvents(
  onEvent: (event: LiveNotifyEvent) => void
): Promise<() => Promise<void>> {
  const listener = await sql.listen(LIVE_CHANNEL, (payload) => {
    try {
      const parsed = JSON.parse(payload) as LiveNotifyEvent;
      onEvent(parsed);
    } catch {
      // ignore malformed notification payloads
    }
  });

  return () => listener.unlisten();
}
