import { asc, desc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { db } from './client';
import { guestbookEntries } from './schema';

export interface GuestbookAuthor {
  githubId: number | null;
  login: string | null;
  avatarUrl: string | null;
}

export interface GuestbookEntry extends GuestbookAuthor {
  id: number;
  name: string;
  message: string;
  createdAt: string;
  replies: GuestbookEntry[];
}

type GuestbookSelectRow = {
  id: number;
  name: string;
  message: string;
  createdAt: Date;
  githubId: number | null;
  login: string | null;
  avatarUrl: string | null;
  parentId: number | null;
};

const GUESTBOOK_PAGE_SIZE = 100;
const GUESTBOOK_RATE_LIMIT_SECONDS = 30;
const GUESTBOOK_RATE_LIMIT_MAX_SECONDS = 15 * 60;
const BURST_WINDOW_MINUTES = 10;
const BURST_STEP = 5;

function toEntry(row: GuestbookSelectRow): GuestbookEntry {
  return {
    id: row.id,
    name: row.name,
    message: row.message,
    createdAt: row.createdAt.toISOString(),
    githubId: row.githubId,
    login: row.login,
    avatarUrl: row.avatarUrl,
    replies: [],
  };
}

const ENTRY_FIELDS = {
  id: guestbookEntries.id,
  name: guestbookEntries.name,
  message: guestbookEntries.message,
  createdAt: guestbookEntries.createdAt,
  githubId: guestbookEntries.githubId,
  login: guestbookEntries.login,
  avatarUrl: guestbookEntries.avatarUrl,
  parentId: guestbookEntries.parentId,
};

export async function listGuestbookEntries(): Promise<GuestbookEntry[]> {
  const rows = await db
    .select(ENTRY_FIELDS)
    .from(guestbookEntries)
    .where(isNull(guestbookEntries.parentId))
    .orderBy(desc(guestbookEntries.createdAt))
    .limit(GUESTBOOK_PAGE_SIZE);

  const entries = rows.map(toEntry);
  if (entries.length === 0) return entries;

  const replies = await db
    .select(ENTRY_FIELDS)
    .from(guestbookEntries)
    .where(
      inArray(
        guestbookEntries.parentId,
        entries.map((entry) => entry.id)
      )
    )
    .orderBy(asc(guestbookEntries.createdAt));

  const byId = new Map(entries.map((entry) => [entry.id, entry]));
  for (const row of replies) {
    if (row.parentId !== null) {
      byId.get(row.parentId)?.replies.push(toEntry(row));
    }
  }

  return entries;
}

export async function guestbookCooldownRemaining(githubId: number): Promise<number> {
  const [row] = await db
    .select({
      sinceLast: sql<
        number | null
      >`EXTRACT(EPOCH FROM (now() - max(${guestbookEntries.createdAt})))::int`,
      recent: sql<number>`count(*) FILTER (WHERE ${guestbookEntries.createdAt} > now() - ${BURST_WINDOW_MINUTES} * interval '1 minute')::int`,
    })
    .from(guestbookEntries)
    .where(eq(guestbookEntries.githubId, githubId));

  if (!row || row.sinceLast === null) return 0;

  const steps = Math.floor(row.recent / BURST_STEP);
  const required = Math.min(
    GUESTBOOK_RATE_LIMIT_SECONDS * 2 ** steps,
    GUESTBOOK_RATE_LIMIT_MAX_SECONDS
  );

  return Math.max(0, required - row.sinceLast);
}

export async function resolveThreadRoot(id: number): Promise<number | null> {
  const [row] = await db
    .select({ id: guestbookEntries.id, parentId: guestbookEntries.parentId })
    .from(guestbookEntries)
    .where(eq(guestbookEntries.id, id))
    .limit(1);

  if (!row) return null;
  return row.parentId ?? row.id;
}

export async function deleteGuestbookEntry(id: number): Promise<boolean> {
  const deleted = await db
    .delete(guestbookEntries)
    .where(eq(guestbookEntries.id, id))
    .returning({ id: guestbookEntries.id });

  return deleted.length > 0;
}

export async function insertGuestbookEntry(
  message: string,
  author: { githubId: number; login: string; avatarUrl: string },
  ip: string,
  parentId: number | null
): Promise<GuestbookEntry> {
  const [row] = await db
    .insert(guestbookEntries)
    .values({
      name: author.login,
      message,
      ip,
      githubId: author.githubId,
      login: author.login,
      avatarUrl: author.avatarUrl,
      parentId,
    })
    .returning(ENTRY_FIELDS);

  return toEntry(row);
}
