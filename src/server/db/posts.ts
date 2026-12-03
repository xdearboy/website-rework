import { and, count, eq } from 'drizzle-orm';
import { db } from './client';
import { postReactions, postViews } from './schema';

export interface PostStats {
  views: number;
  reactions: Record<string, number>;
  reacted: string[];
}

export async function getPostStats(slug: string, ip: string): Promise<PostStats> {
  const [viewsRows, reactionRows, reactedRows] = await Promise.all([
    db.select({ total: count() }).from(postViews).where(eq(postViews.slug, slug)),
    db
      .select({ emoji: postReactions.emoji, total: count() })
      .from(postReactions)
      .where(eq(postReactions.slug, slug))
      .groupBy(postReactions.emoji),
    db
      .select({ emoji: postReactions.emoji })
      .from(postReactions)
      .where(and(eq(postReactions.slug, slug), eq(postReactions.ip, ip))),
  ]);

  return {
    views: Number(viewsRows[0]?.total ?? 0),
    reactions: Object.fromEntries(reactionRows.map((row) => [row.emoji, Number(row.total)])),
    reacted: reactedRows.map((row) => row.emoji),
  };
}

export async function registerPostView(slug: string, ip: string): Promise<PostStats> {
  await db.insert(postViews).values({ slug, ip }).onConflictDoNothing();
  return getPostStats(slug, ip);
}

export async function setPostReaction(
  slug: string,
  emoji: string,
  ip: string,
  reacted: boolean
): Promise<PostStats> {
  if (reacted) {
    await db.insert(postReactions).values({ slug, emoji, ip }).onConflictDoNothing();
  } else {
    await db
      .delete(postReactions)
      .where(
        and(eq(postReactions.slug, slug), eq(postReactions.emoji, emoji), eq(postReactions.ip, ip))
      );
  }
  return getPostStats(slug, ip);
}
