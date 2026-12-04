import { asc, eq, inArray, isNull, notInArray, sql as rawSql } from 'drizzle-orm';
import type { MusicAnalysis, MusicSyncInfo, MusicSyncState } from '../../features/music/types';
import { db, sql } from './client';
import {
  musicGeniusAlbums,
  musicGeniusSongs,
  musicLikes,
  musicSnapshots,
  musicTracks,
} from './schema';

const OWNER_SNAPSHOT_ID = 'owner';
const SYNC_LOCK_STALE_MINUTES = 15;

export interface StoredMusicTrack {
  trackId: string;
  title: string;
  artists: string[];
  albumId: string | null;
  albumTitle: string | null;
  albumTrackCount: number | null;
  year: number | null;
  genre: string | null;
  durationMs: number | null;
  labels: string[];
  explicit: boolean;
  available: boolean;
  hasClip: boolean;
  version: string | null;
  ymCredits: Record<string, string[]> | null;
  likedAt: string | null;
}

export interface StoredGeniusAlbum {
  ymAlbumId: string;
  geniusAlbumId: number | null;
  notFound: boolean;
  data: {
    name?: string;
    performanceGroups?: Record<string, string[]>;
    tracks?: Array<{ id: number; title: string }>;
  } | null;
}

export interface StoredGeniusSong {
  ymTrackId: string;
  geniusSongId: number | null;
  notFound: boolean;
  data: {
    producers?: string[];
    customPerformances?: Record<string, string[]>;
  } | null;
}

export interface MusicSnapshotRecord {
  libraryRevision: number | null;
  analysis: MusicAnalysis | null;
  sync: MusicSyncInfo;
}

export async function getMusicSnapshot(): Promise<MusicSnapshotRecord> {
  if (!process.env.DATABASE_URL) {
    return {
      libraryRevision: null,
      analysis: null,
      sync: { state: 'idle', stage: null, revision: null, syncedAt: null, error: null },
    };
  }

  const rows = await db
    .select()
    .from(musicSnapshots)
    .where(eq(musicSnapshots.id, OWNER_SNAPSHOT_ID))
    .limit(1);

  const row = rows[0];
  if (!row) {
    return {
      libraryRevision: null,
      analysis: null,
      sync: { state: 'idle', stage: null, revision: null, syncedAt: null, error: null },
    };
  }

  return {
    libraryRevision: row.libraryRevision ?? null,
    analysis: (row.analysis as MusicAnalysis | null) ?? null,
    sync: {
      state: (row.syncState as MusicSyncState) ?? 'idle',
      stage: row.syncStage ?? null,
      revision: row.libraryRevision ?? null,
      syncedAt: row.syncedAt ? row.syncedAt.toISOString() : null,
      error: row.syncError ?? null,
    },
  };
}

export async function tryAcquireMusicSyncLock(stage: string): Promise<boolean> {
  await db
    .insert(musicSnapshots)
    .values({
      id: OWNER_SNAPSHOT_ID,
      syncState: 'idle',
    })
    .onConflictDoNothing();

  const updated = await sql`
    UPDATE music_snapshots
    SET sync_state = 'syncing',
        sync_stage = ${stage},
        sync_error = NULL,
        sync_started_at = now(),
        updated_at = now()
    WHERE id = ${OWNER_SNAPSHOT_ID}
      AND (
        sync_state <> 'syncing'
        OR sync_started_at IS NULL
        OR sync_started_at < now() - (${SYNC_LOCK_STALE_MINUTES} * interval '1 minute')
      )
    RETURNING id
  `;

  return updated.length > 0;
}

export async function updateMusicSnapshotProgress(params: {
  state: MusicSyncState;
  stage: string | null;
  libraryRevision?: number | null;
  analysis?: MusicAnalysis | null;
  error?: string | null;
  markSynced?: boolean;
}): Promise<void> {
  const existing = await getMusicSnapshot();
  const nextRevision =
    params.libraryRevision !== undefined ? params.libraryRevision : existing.libraryRevision;
  const nextAnalysis = params.analysis !== undefined ? params.analysis : existing.analysis;

  await db
    .insert(musicSnapshots)
    .values({
      id: OWNER_SNAPSHOT_ID,
      libraryRevision: nextRevision,
      analysis: nextAnalysis as Record<string, unknown> | null,
      syncState: params.state,
      syncStage: params.stage,
      syncError: params.error ?? null,
      syncedAt: params.markSynced ? new Date() : null,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: musicSnapshots.id,
      set: {
        libraryRevision: nextRevision,
        analysis: nextAnalysis as Record<string, unknown> | null,
        syncState: params.state,
        syncStage: params.stage,
        syncError: params.error ?? null,
        ...(params.markSynced ? { syncedAt: new Date() } : {}),
        updatedAt: new Date(),
      },
    });
}

export async function findExistingTrackIds(trackIds: string[]): Promise<Set<string>> {
  if (trackIds.length === 0) return new Set();
  const found = new Set<string>();
  const chunkSize = 1000;
  for (let i = 0; i < trackIds.length; i += chunkSize) {
    const chunk = trackIds.slice(i, i + chunkSize);
    const rows = await db
      .select({ trackId: musicTracks.trackId })
      .from(musicTracks)
      .where(inArray(musicTracks.trackId, chunk));
    for (const row of rows) {
      found.add(row.trackId);
    }
  }
  return found;
}

export async function upsertMusicTracksBatch(
  tracks: Array<Omit<StoredMusicTrack, 'ymCredits' | 'likedAt'>>
): Promise<void> {
  if (tracks.length === 0) return;
  const chunkSize = 250;
  for (let i = 0; i < tracks.length; i += chunkSize) {
    const chunk = tracks.slice(i, i + chunkSize);
    await db
      .insert(musicTracks)
      .values(
        chunk.map((t) => ({
          trackId: t.trackId,
          title: t.title,
          artists: t.artists,
          albumId: t.albumId,
          albumTitle: t.albumTitle,
          albumTrackCount: t.albumTrackCount,
          year: t.year,
          genre: t.genre,
          durationMs: t.durationMs,
          labels: t.labels,
          explicit: t.explicit,
          available: t.available,
          hasClip: t.hasClip,
          version: t.version,
          updatedAt: new Date(),
        }))
      )
      .onConflictDoUpdate({
        target: musicTracks.trackId,
        set: {
          title: rawSql`excluded.title`,
          artists: rawSql`excluded.artists`,
          albumId: rawSql`excluded.album_id`,
          albumTitle: rawSql`excluded.album_title`,
          albumTrackCount: rawSql`excluded.album_track_count`,
          year: rawSql`excluded.year`,
          genre: rawSql`excluded.genre`,
          durationMs: rawSql`excluded.duration_ms`,
          labels: rawSql`excluded.labels`,
          explicit: rawSql`excluded.explicit`,
          available: rawSql`excluded.available`,
          hasClip: rawSql`excluded.has_clip`,
          version: rawSql`excluded.version`,
          updatedAt: new Date(),
        },
      });
  }
}

export async function replaceMusicLikes(
  likes: Array<{ trackId: string; likedAt: string | null; position: number }>
): Promise<void> {
  const likedIds = likes.map((l) => l.trackId);
  if (likedIds.length === 0) {
    await db.delete(musicLikes);
    return;
  }

  // Delete unliked tracks in chunks or all at once via NOT IN when safe
  if (likedIds.length <= 15000) {
    await db.delete(musicLikes).where(notInArray(musicLikes.trackId, likedIds));
  } else {
    await db.delete(musicLikes);
  }

  const chunkSize = 500;
  for (let i = 0; i < likes.length; i += chunkSize) {
    const chunk = likes.slice(i, i + chunkSize);
    await db
      .insert(musicLikes)
      .values(
        chunk.map((item) => ({
          trackId: item.trackId,
          likedAt: item.likedAt,
          position: item.position,
          syncedAt: new Date(),
        }))
      )
      .onConflictDoUpdate({
        target: musicLikes.trackId,
        set: {
          likedAt: rawSql`excluded.liked_at`,
          position: rawSql`excluded.position`,
          syncedAt: new Date(),
        },
      });
  }
}

export async function listLikedMusicTracks(): Promise<StoredMusicTrack[]> {
  const rows = await db
    .select({
      trackId: musicTracks.trackId,
      title: musicTracks.title,
      artists: musicTracks.artists,
      albumId: musicTracks.albumId,
      albumTitle: musicTracks.albumTitle,
      albumTrackCount: musicTracks.albumTrackCount,
      year: musicTracks.year,
      genre: musicTracks.genre,
      durationMs: musicTracks.durationMs,
      labels: musicTracks.labels,
      explicit: musicTracks.explicit,
      available: musicTracks.available,
      hasClip: musicTracks.hasClip,
      version: musicTracks.version,
      ymCredits: musicTracks.ymCredits,
      likedAt: musicLikes.likedAt,
    })
    .from(musicLikes)
    .innerJoin(musicTracks, eq(musicLikes.trackId, musicTracks.trackId))
    .orderBy(asc(musicLikes.position));

  return rows;
}

export async function listTrackIdsMissingYmCredits(limit: number): Promise<string[]> {
  const rows = await db
    .select({ trackId: musicLikes.trackId })
    .from(musicLikes)
    .innerJoin(musicTracks, eq(musicLikes.trackId, musicTracks.trackId))
    .where(isNull(musicTracks.ymCreditsFetchedAt))
    .orderBy(asc(musicLikes.position))
    .limit(limit);

  return rows.map((r) => r.trackId);
}

export async function saveTrackYmCredits(
  trackId: string,
  credits: Record<string, string[]>
): Promise<void> {
  await db
    .update(musicTracks)
    .set({
      ymCredits: credits,
      ymCreditsFetchedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(musicTracks.trackId, trackId));
}

export async function listAllGeniusAlbums(): Promise<Map<string, StoredGeniusAlbum>> {
  const rows = await db.select().from(musicGeniusAlbums);
  const map = new Map<string, StoredGeniusAlbum>();
  for (const row of rows) {
    map.set(row.ymAlbumId, {
      ymAlbumId: row.ymAlbumId,
      geniusAlbumId: row.geniusAlbumId ?? null,
      notFound: row.notFound,
      data: row.data ?? null,
    });
  }
  return map;
}

export async function upsertGeniusAlbum(album: StoredGeniusAlbum): Promise<void> {
  await db
    .insert(musicGeniusAlbums)
    .values({
      ymAlbumId: album.ymAlbumId,
      geniusAlbumId: album.geniusAlbumId,
      notFound: album.notFound,
      data: album.data,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: musicGeniusAlbums.ymAlbumId,
      set: {
        geniusAlbumId: album.geniusAlbumId,
        notFound: album.notFound,
        data: album.data,
        updatedAt: new Date(),
      },
    });
}

export async function listAllGeniusSongs(): Promise<Map<string, StoredGeniusSong>> {
  const rows = await db.select().from(musicGeniusSongs);
  const map = new Map<string, StoredGeniusSong>();
  for (const row of rows) {
    map.set(row.ymTrackId, {
      ymTrackId: row.ymTrackId,
      geniusSongId: row.geniusSongId ?? null,
      notFound: row.notFound,
      data: row.data ?? null,
    });
  }
  return map;
}

export async function upsertGeniusSong(song: StoredGeniusSong): Promise<void> {
  await db
    .insert(musicGeniusSongs)
    .values({
      ymTrackId: song.ymTrackId,
      geniusSongId: song.geniusSongId,
      notFound: song.notFound,
      data: song.data,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: musicGeniusSongs.ymTrackId,
      set: {
        geniusSongId: song.geniusSongId,
        notFound: song.notFound,
        data: song.data,
        updatedAt: new Date(),
      },
    });
}
