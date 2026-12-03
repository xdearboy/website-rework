import { and, eq, gt, lte, sql } from 'drizzle-orm';
import { db } from './client';
import { sessions } from './schema';

export interface SessionUser {
  githubId: number;
  login: string;
  avatarUrl: string;
}

const SESSION_TTL_DAYS = 30;

export async function createSession(token: string, user: SessionUser): Promise<void> {
  await db.insert(sessions).values({
    token,
    githubId: user.githubId,
    login: user.login,
    avatarUrl: user.avatarUrl,
    expiresAt: sql`now() + ${SESSION_TTL_DAYS} * interval '1 day'`,
  });
}

export async function getSession(token: string): Promise<SessionUser | null> {
  const [row] = await db
    .select({
      githubId: sessions.githubId,
      login: sessions.login,
      avatarUrl: sessions.avatarUrl,
    })
    .from(sessions)
    .where(and(eq(sessions.token, token), gt(sessions.expiresAt, sql`now()`)))
    .limit(1);

  return row ?? null;
}

export async function deleteSession(token: string): Promise<void> {
  await db.delete(sessions).where(eq(sessions.token, token));
}

export async function deleteExpiredSessions(): Promise<void> {
  await db.delete(sessions).where(lte(sessions.expiresAt, sql`now()`));
}
