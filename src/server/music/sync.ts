import {
  findExistingTrackIds,
  getMusicSnapshot,
  listAllGeniusAlbums,
  listAllGeniusSongs,
  listLikedMusicTracks,
  listTrackIdsMissingYmCredits,
  replaceMusicLikes,
  saveTrackYmCredits,
  tryAcquireMusicSyncLock,
  updateMusicSnapshotProgress,
  upsertGeniusAlbum,
  upsertGeniusSong,
  upsertMusicTracksBatch,
} from '../db';
import { logError, logInfo, logWarn } from '../lib/logger';
import { analyzeMusicLibrary } from './analyzer';
import {
  fetchGeniusAlbumDetails,
  fetchGeniusSongDetails,
  searchGeniusAlbumId,
  searchGeniusSongId,
  titlesMatch,
} from './genius-client';
import {
  YandexMusicApiError,
  fetchYmAccountUid,
  fetchYmLikedLibrary,
  fetchYmTrackCredits,
  fetchYmTracksBatch,
} from './ym-client';

const SYNC_INTERVAL_MS = 6 * 60 * 60 * 1000;
const INITIAL_SYNC_DELAY_MS = 5_000;
const YM_CREDITS_BATCH_PER_RUN = 1000;
const YM_CREDITS_CONCURRENCY = 10;
const GENIUS_ALBUMS_PER_RUN = 80;
const GENIUS_SONGS_PER_RUN = 300;
const GENIUS_CONCURRENCY = 5;

let schedulerTimer: ReturnType<typeof setInterval> | null = null;
let startupTimer: ReturnType<typeof setTimeout> | null = null;
let cachedPodSnapshot: {
  fetchedAt: number;
  data: Awaited<ReturnType<typeof getMusicSnapshot>>;
} | null = null;

export function invalidateMusicPodCache(): void {
  cachedPodSnapshot = null;
}

export async function getCachedMusicSnapshot() {
  const now = Date.now();
  if (cachedPodSnapshot) {
    const ttl = cachedPodSnapshot.data.sync.state === 'syncing' ? 2_000 : 30_000;
    if (now - cachedPodSnapshot.fetchedAt < ttl) {
      return cachedPodSnapshot.data;
    }
  }
  const fresh = await getMusicSnapshot();
  cachedPodSnapshot = { fetchedAt: now, data: fresh };
  return fresh;
}

async function runPool<T>(
  items: T[],
  concurrency: number,
  worker: (item: T) => Promise<void>
): Promise<void> {
  if (items.length === 0) return;
  let index = 0;
  const runners = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (index < items.length) {
      const current = items[index++];
      if (current !== undefined) {
        await worker(current);
      }
    }
  });
  await Promise.all(runners);
}

async function recomputeAndSaveSnapshot(
  stage: string,
  state: 'idle' | 'syncing',
  revision: number | null,
  markSynced = false
): Promise<void> {
  const [tracks, geniusAlbums, geniusSongs] = await Promise.all([
    listLikedMusicTracks(),
    listAllGeniusAlbums(),
    listAllGeniusSongs(),
  ]);
  const analysis = analyzeMusicLibrary(tracks, geniusAlbums, geniusSongs, 30);
  await updateMusicSnapshotProgress({
    state,
    stage,
    libraryRevision: revision,
    analysis,
    markSynced,
  });
  invalidateMusicPodCache();
}

export async function runMusicSync(options: { force?: boolean } = {}): Promise<boolean> {
  const token = process.env.YANDEX_MUSIC_TOKEN?.trim();
  if (!token || !process.env.DATABASE_URL) {
    return false;
  }

  const acquired = await tryAcquireMusicSyncLock('phase1_library');
  if (!acquired) {
    return false;
  }
  invalidateMusicPodCache();

  let currentRevision: number | null = null;

  try {
    const existing = await getMusicSnapshot();
    currentRevision = existing.libraryRevision;

    const uid = await fetchYmAccountUid(token);
    const library = await fetchYmLikedLibrary(token, uid);
    currentRevision = library.revision;

    const libraryChanged =
      options.force ||
      existing.analysis === null ||
      existing.libraryRevision === null ||
      library.revision === null ||
      library.revision !== existing.libraryRevision;

    if (libraryChanged) {
      const allIds = library.entries.map((e) => e.trackId);
      const existingIds = await findExistingTrackIds(allIds);
      const missingEntries = options.force
        ? library.entries
        : library.entries.filter((e) => !existingIds.has(e.trackId));

      if (missingEntries.length > 0) {
        const fetchedTracks = await fetchYmTracksBatch(token, missingEntries);
        await upsertMusicTracksBatch(fetchedTracks);
      }

      await replaceMusicLikes(
        library.entries.map((entry, idx) => ({
          trackId: entry.trackId,
          likedAt: entry.likedAt,
          position: idx,
        }))
      );

      await recomputeAndSaveSnapshot('phase1_ready', 'syncing', library.revision, true);
      logInfo('music-sync-phase1', {
        totalLiked: library.entries.length,
        fetchedNew: missingEntries.length,
        revision: library.revision,
      });
    }

    // Phase 2A: YM track credits (incremental per run)
    const missingYmCreditsIds = await listTrackIdsMissingYmCredits(YM_CREDITS_BATCH_PER_RUN);
    if (missingYmCreditsIds.length > 0) {
      await updateMusicSnapshotProgress({
        state: 'syncing',
        stage: `ym_credits (${missingYmCreditsIds.length})`,
        libraryRevision: currentRevision,
      });
      invalidateMusicPodCache();

      await runPool(missingYmCreditsIds, YM_CREDITS_CONCURRENCY, async (trackId) => {
        try {
          const credits = await fetchYmTrackCredits(token, trackId);
          await saveTrackYmCredits(trackId, credits);
        } catch (err) {
          if (
            err instanceof YandexMusicApiError &&
            (err.statusCode === 401 || err.statusCode === 403)
          ) {
            throw err;
          }
          logWarn('ym-credits-fetch-skipped', { trackId });
        }
      });

      await recomputeAndSaveSnapshot('ym_credits_ready', 'syncing', currentRevision, true);
    }

    // Phase 2B: Genius album & song enrichment (incremental per run)
    const [tracks, geniusAlbums, geniusSongs] = await Promise.all([
      listLikedMusicTracks(),
      listAllGeniusAlbums(),
      listAllGeniusSongs(),
    ]);

    const albumGroups = new Map<string, typeof tracks>();
    for (const track of tracks) {
      if (track.albumId && track.albumTitle) {
        const list = albumGroups.get(track.albumId) ?? [];
        list.push(track);
        albumGroups.set(track.albumId, list);
      }
    }

    const pendingAlbums = Array.from(albumGroups.entries())
      .filter(([aid]) => !geniusAlbums.has(aid))
      .sort((a, b) => b[1].length - a[1].length)
      .slice(0, GENIUS_ALBUMS_PER_RUN);

    if (pendingAlbums.length > 0) {
      await updateMusicSnapshotProgress({
        state: 'syncing',
        stage: `genius_albums (${pendingAlbums.length})`,
        libraryRevision: currentRevision,
      });
      invalidateMusicPodCache();

      await runPool(pendingAlbums, GENIUS_CONCURRENCY, async ([ymAlbumId, group]) => {
        const rep = group[0];
        if (!rep?.albumTitle) return;
        const geniusId = await searchGeniusAlbumId(rep.albumTitle, rep.artists);
        if (!geniusId) {
          await upsertGeniusAlbum({
            ymAlbumId,
            geniusAlbumId: null,
            notFound: true,
            data: null,
          });
          return;
        }
        const details = await fetchGeniusAlbumDetails(geniusId);
        await upsertGeniusAlbum({
          ymAlbumId,
          geniusAlbumId: geniusId,
          notFound: !details,
          data: details
            ? {
                name: details.name,
                performanceGroups: details.performanceGroups,
                tracks: details.tracks,
              }
            : null,
        });
      });
    }

    const refreshedGeniusAlbums =
      pendingAlbums.length > 0 ? await listAllGeniusAlbums() : geniusAlbums;

    const artistFreq = new Map<string, number>();
    for (const track of tracks) {
      for (const artist of track.artists) {
        artistFreq.set(artist, (artistFreq.get(artist) ?? 0) + 1);
      }
    }
    const topArtists = new Set(
      Array.from(artistFreq.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 30)
        .map(([name]) => name)
    );

    const pendingSongs: Array<{
      track: (typeof tracks)[number];
      matchedGeniusSongId: number | null;
    }> = [];

    for (const track of tracks) {
      if (geniusSongs.has(track.trackId)) continue;

      let matchedGeniusSongId: number | null = null;
      if (track.albumId) {
        const alb = refreshedGeniusAlbums.get(track.albumId);
        for (const candidate of alb?.data?.tracks ?? []) {
          if (titlesMatch(track.title, candidate.title)) {
            matchedGeniusSongId = candidate.id;
            break;
          }
        }
      }

      if (
        matchedGeniusSongId !== null ||
        track.hasClip ||
        track.artists.some((artist) => topArtists.has(artist))
      ) {
        pendingSongs.push({ track, matchedGeniusSongId });
      }
    }

    // Prioritize direct album matches and clip tracks first
    pendingSongs.sort((a, b) => {
      const scoreA = (a.matchedGeniusSongId ? 2 : 0) + (a.track.hasClip ? 1 : 0);
      const scoreB = (b.matchedGeniusSongId ? 2 : 0) + (b.track.hasClip ? 1 : 0);
      return scoreB - scoreA;
    });

    const songsSlice = pendingSongs.slice(0, GENIUS_SONGS_PER_RUN);
    if (songsSlice.length > 0) {
      await updateMusicSnapshotProgress({
        state: 'syncing',
        stage: `genius_songs (${songsSlice.length})`,
        libraryRevision: currentRevision,
      });
      invalidateMusicPodCache();

      await runPool(songsSlice, GENIUS_CONCURRENCY, async ({ track, matchedGeniusSongId }) => {
        const geniusSongId =
          matchedGeniusSongId ?? (await searchGeniusSongId(track.title, track.artists));
        if (!geniusSongId) {
          await upsertGeniusSong({
            ymTrackId: track.trackId,
            geniusSongId: null,
            notFound: true,
            data: null,
          });
          return;
        }
        const details = await fetchGeniusSongDetails(geniusSongId);
        await upsertGeniusSong({
          ymTrackId: track.trackId,
          geniusSongId,
          notFound: !details,
          data: details
            ? {
                producers: details.producers,
                customPerformances: details.customPerformances,
              }
            : null,
        });
      });
    }

    await recomputeAndSaveSnapshot('complete', 'idle', currentRevision, true);
    logInfo('music-sync-complete', { revision: currentRevision });
    return true;
  } catch (err) {
    const safeMessage = err instanceof Error ? err.message : 'Music sync failed';
    logError('music-sync-failed', err);
    await updateMusicSnapshotProgress({
      state: 'error',
      stage: null,
      libraryRevision: currentRevision,
      error: safeMessage.slice(0, 200),
    }).catch(() => {});
    invalidateMusicPodCache();
    return false;
  }
}

export function startMusicBackgroundScheduler(): void {
  if (!process.env.YANDEX_MUSIC_TOKEN?.trim() || !process.env.DATABASE_URL) {
    return;
  }

  startupTimer = setTimeout(() => {
    void runMusicSync();
  }, INITIAL_SYNC_DELAY_MS);
  startupTimer.unref();

  schedulerTimer = setInterval(() => {
    void runMusicSync();
  }, SYNC_INTERVAL_MS);
  schedulerTimer.unref();
}

export function stopMusicBackgroundScheduler(): void {
  if (startupTimer) {
    clearTimeout(startupTimer);
    startupTimer = null;
  }
  if (schedulerTimer) {
    clearInterval(schedulerTimer);
    schedulerTimer = null;
  }
}
