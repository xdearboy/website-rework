import {
  type AnyPgColumn,
  bigint,
  boolean,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';
import { sql } from './client';

export const guestbookEntries = pgTable('guestbook_entries', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  message: text('message').notNull(),
  ip: text('ip'),
  githubId: bigint('github_id', { mode: 'number' }),
  login: text('login'),
  avatarUrl: text('avatar_url'),
  parentId: integer('parent_id').references((): AnyPgColumn => guestbookEntries.id, {
    onDelete: 'cascade',
  }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const postViews = pgTable(
  'post_views',
  {
    slug: text('slug').notNull(),
    ip: text('ip').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.slug, table.ip] })]
);

export const postReactions = pgTable(
  'post_reactions',
  {
    slug: text('slug').notNull(),
    emoji: text('emoji').notNull(),
    ip: text('ip').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.slug, table.emoji, table.ip] })]
);

export const sessions = pgTable('sessions', {
  token: text('token').primaryKey(),
  githubId: bigint('github_id', { mode: 'number' }).notNull(),
  login: text('login').notNull(),
  avatarUrl: text('avatar_url').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
});

export const wishlistReservations = pgTable('wishlist_reservations', {
  itemId: text('item_id').primaryKey(),
  reservedBy: text('reserved_by'),
  githubId: bigint('github_id', { mode: 'number' }),
  login: text('login'),
  avatarUrl: text('avatar_url'),
  cancelToken: text('cancel_token').notNull(),
  ip: text('ip').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const livePresence = pgTable('live_presence', {
  connectionId: text('connection_id').primaryKey(),
  clientId: text('client_id').notNull(),
  githubId: bigint('github_id', { mode: 'number' }),
  login: text('login'),
  avatarUrl: text('avatar_url'),
  page: text('page').notNull().default('/'),
  lastSeenAt: timestamp('last_seen_at', { withTimezone: true }).notNull().defaultNow(),
});

export const liveMessages = pgTable('live_messages', {
  id: serial('id').primaryKey(),
  githubId: bigint('github_id', { mode: 'number' }).notNull(),
  login: text('login').notNull(),
  avatarUrl: text('avatar_url').notNull(),
  message: text('message').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const musicTracks = pgTable('music_tracks', {
  trackId: text('track_id').primaryKey(),
  title: text('title').notNull(),
  artists: jsonb('artists').$type<string[]>().notNull(),
  albumId: text('album_id'),
  albumTitle: text('album_title'),
  albumTrackCount: integer('album_track_count'),
  year: integer('year'),
  genre: text('genre'),
  durationMs: integer('duration_ms'),
  labels: jsonb('labels').$type<string[]>().notNull(),
  explicit: boolean('explicit').notNull().default(false),
  available: boolean('available').notNull().default(true),
  hasClip: boolean('has_clip').notNull().default(false),
  version: text('version'),
  ymCredits: jsonb('ym_credits').$type<Record<string, string[]>>(),
  ymCreditsFetchedAt: timestamp('ym_credits_fetched_at', { withTimezone: true }),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const musicLikes = pgTable('music_likes', {
  trackId: text('track_id').primaryKey(),
  likedAt: text('liked_at'),
  position: integer('position').notNull(),
  syncedAt: timestamp('synced_at', { withTimezone: true }).notNull().defaultNow(),
});

export const musicGeniusAlbums = pgTable('music_genius_albums', {
  ymAlbumId: text('ym_album_id').primaryKey(),
  geniusAlbumId: integer('genius_album_id'),
  notFound: boolean('not_found').notNull().default(false),
  data: jsonb('data').$type<{
    name?: string;
    performanceGroups?: Record<string, string[]>;
    tracks?: Array<{ id: number; title: string }>;
  }>(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const musicGeniusSongs = pgTable('music_genius_songs', {
  ymTrackId: text('ym_track_id').primaryKey(),
  geniusSongId: integer('genius_song_id'),
  notFound: boolean('not_found').notNull().default(false),
  data: jsonb('data').$type<{
    producers?: string[];
    customPerformances?: Record<string, string[]>;
  }>(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const musicSnapshots = pgTable('music_snapshots', {
  id: text('id').primaryKey(),
  libraryRevision: integer('library_revision'),
  analysis: jsonb('analysis').$type<Record<string, unknown>>(),
  syncState: text('sync_state').notNull().default('idle'),
  syncStage: text('sync_stage'),
  syncError: text('sync_error'),
  syncedAt: timestamp('synced_at', { withTimezone: true }),
  syncStartedAt: timestamp('sync_started_at', { withTimezone: true }),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export async function ensureSchema(): Promise<void> {
  await sql`
    CREATE TABLE IF NOT EXISTS guestbook_entries (
      id SERIAL PRIMARY KEY,
      name TEXT NOT NULL,
      message TEXT NOT NULL,
      ip TEXT,
      github_id BIGINT,
      login TEXT,
      avatar_url TEXT,
      parent_id INTEGER REFERENCES guestbook_entries(id) ON DELETE CASCADE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `;

  await sql`ALTER TABLE guestbook_entries ADD COLUMN IF NOT EXISTS github_id BIGINT`;
  await sql`ALTER TABLE guestbook_entries ADD COLUMN IF NOT EXISTS login TEXT`;
  await sql`ALTER TABLE guestbook_entries ADD COLUMN IF NOT EXISTS avatar_url TEXT`;
  await sql`
    ALTER TABLE guestbook_entries
    ADD COLUMN IF NOT EXISTS parent_id INTEGER
    REFERENCES guestbook_entries(id) ON DELETE CASCADE
  `;
  await sql`ALTER TABLE guestbook_entries ALTER COLUMN ip DROP NOT NULL`;

  await sql`
    CREATE TABLE IF NOT EXISTS post_views (
      slug TEXT NOT NULL,
      ip TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      PRIMARY KEY (slug, ip)
    )
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS post_reactions (
      slug TEXT NOT NULL,
      emoji TEXT NOT NULL,
      ip TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      PRIMARY KEY (slug, emoji, ip)
    )
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      github_id BIGINT NOT NULL,
      login TEXT NOT NULL,
      avatar_url TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      expires_at TIMESTAMPTZ NOT NULL
    )
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS wishlist_reservations (
      item_id TEXT PRIMARY KEY,
      reserved_by TEXT,
      github_id BIGINT,
      login TEXT,
      avatar_url TEXT,
      cancel_token TEXT NOT NULL,
      ip TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `;
  await sql`ALTER TABLE wishlist_reservations ADD COLUMN IF NOT EXISTS github_id BIGINT`;
  await sql`ALTER TABLE wishlist_reservations ADD COLUMN IF NOT EXISTS login TEXT`;
  await sql`ALTER TABLE wishlist_reservations ADD COLUMN IF NOT EXISTS avatar_url TEXT`;

  await sql`
    CREATE TABLE IF NOT EXISTS live_presence (
      connection_id TEXT PRIMARY KEY,
      client_id TEXT NOT NULL,
      github_id BIGINT,
      login TEXT,
      avatar_url TEXT,
      page TEXT NOT NULL DEFAULT '/',
      last_seen_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS live_messages (
      id SERIAL PRIMARY KEY,
      github_id BIGINT NOT NULL,
      login TEXT NOT NULL,
      avatar_url TEXT NOT NULL,
      message TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS music_tracks (
      track_id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      artists JSONB NOT NULL DEFAULT '[]'::jsonb,
      album_id TEXT,
      album_title TEXT,
      album_track_count INTEGER,
      year INTEGER,
      genre TEXT,
      duration_ms INTEGER,
      labels JSONB NOT NULL DEFAULT '[]'::jsonb,
      explicit BOOLEAN NOT NULL DEFAULT false,
      available BOOLEAN NOT NULL DEFAULT true,
      has_clip BOOLEAN NOT NULL DEFAULT false,
      version TEXT,
      ym_credits JSONB,
      ym_credits_fetched_at TIMESTAMPTZ,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS music_likes (
      track_id TEXT PRIMARY KEY,
      liked_at TEXT,
      position INTEGER NOT NULL,
      synced_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS music_genius_albums (
      ym_album_id TEXT PRIMARY KEY,
      genius_album_id INTEGER,
      not_found BOOLEAN NOT NULL DEFAULT false,
      data JSONB,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS music_genius_songs (
      ym_track_id TEXT PRIMARY KEY,
      genius_song_id INTEGER,
      not_found BOOLEAN NOT NULL DEFAULT false,
      data JSONB,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS music_snapshots (
      id TEXT PRIMARY KEY,
      library_revision INTEGER,
      analysis JSONB,
      sync_state TEXT NOT NULL DEFAULT 'idle',
      sync_stage TEXT,
      sync_error TEXT,
      synced_at TIMESTAMPTZ,
      sync_started_at TIMESTAMPTZ,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `;
}
