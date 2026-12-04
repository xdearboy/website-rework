import type { StoredMusicTrack } from '../db/music';

const YM_API_BASE = 'https://api.music.yandex.net';
const YM_CLIENT_HEADER = 'YandexMusic/Android';
const YM_TIMEOUT_MS = 15_000;
const YM_BATCH_SIZE = 200;

export class YandexMusicApiError extends Error {
  readonly statusCode: number | null;

  constructor(message: string, statusCode: number | null = null) {
    super(message);
    this.name = 'YandexMusicApiError';
    this.statusCode = statusCode;
  }
}

export interface YmLikedEntry {
  trackId: string;
  albumId: string | null;
  likedAt: string | null;
}

export interface YmLikedLibrary {
  revision: number | null;
  entries: YmLikedEntry[];
}

interface RawYmArtist {
  name?: unknown;
}

interface RawYmAlbum {
  id?: unknown;
  title?: unknown;
  trackCount?: unknown;
  year?: unknown;
  genre?: unknown;
  labels?: Array<{ name?: unknown } | string>;
}

interface RawYmTrack {
  id?: unknown;
  title?: unknown;
  artists?: RawYmArtist[];
  albums?: RawYmAlbum[];
  durationMs?: unknown;
  contentWarning?: unknown;
  explicit?: unknown;
  available?: unknown;
  clipIds?: unknown[];
  version?: unknown;
}

async function ymRequest<T>(
  path: string,
  token: string,
  init: { method?: 'GET' | 'POST'; formData?: Record<string, string> } = {}
): Promise<T> {
  if (!token.trim()) {
    throw new YandexMusicApiError('Yandex Music token is empty');
  }

  const headers: Record<string, string> = {
    Authorization: `OAuth ${token.trim()}`,
    'X-Yandex-Music-Client': YM_CLIENT_HEADER,
    Accept: 'application/json',
    'User-Agent': 'd3vo-music-sync/1.0',
  };

  let body: string | undefined;
  if (init.formData) {
    headers['Content-Type'] = 'application/x-www-form-urlencoded';
    body = new URLSearchParams(init.formData).toString();
  }

  const response = await fetch(`${YM_API_BASE}${path}`, {
    method: init.method ?? 'GET',
    headers,
    body,
    signal: AbortSignal.timeout(YM_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new YandexMusicApiError(
      `Yandex Music API error on ${path}: HTTP ${response.status}`,
      response.status
    );
  }

  const parsed = (await response.json()) as {
    result?: T;
    error?: { message?: string } | string;
  };
  if (parsed.error) {
    const msg =
      typeof parsed.error === 'string'
        ? parsed.error
        : (parsed.error.message ?? 'Unknown Yandex Music API error');
    throw new YandexMusicApiError(msg);
  }

  if (parsed.result === undefined) {
    throw new YandexMusicApiError(`Missing result in ${path} response`);
  }

  return parsed.result;
}

export async function fetchYmAccountUid(token: string): Promise<number> {
  const result = await ymRequest<{ account?: { uid?: unknown } }>('/account/status', token);
  const uid = result.account?.uid;
  if (typeof uid !== 'number' && typeof uid !== 'string') {
    throw new YandexMusicApiError('Unable to resolve Yandex Music account UID');
  }
  const numericUid = Number(uid);
  if (!Number.isFinite(numericUid) || numericUid <= 0) {
    throw new YandexMusicApiError('Invalid Yandex Music account UID');
  }
  return numericUid;
}

export async function fetchYmLikedLibrary(token: string, uid: number): Promise<YmLikedLibrary> {
  const result = await ymRequest<{
    library?: {
      revision?: unknown;
      tracks?: Array<{ id?: unknown; albumId?: unknown; timestamp?: unknown }>;
    };
  }>(`/users/${uid}/likes/tracks`, token);

  const library = result.library;
  if (!library || !Array.isArray(library.tracks)) {
    throw new YandexMusicApiError('Missing library tracks in Yandex Music response');
  }

  const revision =
    typeof library.revision === 'number' && Number.isFinite(library.revision)
      ? library.revision
      : null;

  const seen = new Set<string>();
  const entries: YmLikedEntry[] = [];
  for (const item of library.tracks) {
    if (item.id === undefined || item.id === null) continue;
    const trackId = String(item.id);
    if (seen.has(trackId)) continue;
    seen.add(trackId);
    entries.push({
      trackId,
      albumId: item.albumId !== undefined && item.albumId !== null ? String(item.albumId) : null,
      likedAt: typeof item.timestamp === 'string' ? item.timestamp : null,
    });
  }

  return { revision, entries };
}

function normalizeRawYmTrack(
  raw: RawYmTrack,
  fallbackAlbumId: string | null = null
): Omit<StoredMusicTrack, 'ymCredits' | 'likedAt'> | null {
  if (raw.id === undefined || raw.id === null) return null;
  const trackId = String(raw.id);

  const artists: string[] = [];
  if (Array.isArray(raw.artists)) {
    for (const artist of raw.artists) {
      const name = typeof artist?.name === 'string' ? artist.name.trim() : '';
      if (name && !artists.includes(name)) {
        artists.push(name);
      }
    }
  }
  if (artists.length === 0) {
    artists.push('Unknown Artist');
  }

  const primaryAlbum = Array.isArray(raw.albums) && raw.albums.length > 0 ? raw.albums[0] : null;
  const albumId =
    primaryAlbum?.id !== undefined && primaryAlbum.id !== null
      ? String(primaryAlbum.id)
      : fallbackAlbumId;

  const albumTitle =
    typeof primaryAlbum?.title === 'string' && primaryAlbum.title.trim()
      ? primaryAlbum.title.trim()
      : null;

  const albumTrackCount =
    typeof primaryAlbum?.trackCount === 'number' &&
    Number.isInteger(primaryAlbum.trackCount) &&
    primaryAlbum.trackCount > 0
      ? primaryAlbum.trackCount
      : null;

  const year =
    typeof primaryAlbum?.year === 'number' &&
    Number.isInteger(primaryAlbum.year) &&
    primaryAlbum.year >= 1900 &&
    primaryAlbum.year <= 2100
      ? primaryAlbum.year
      : null;

  const genre =
    typeof primaryAlbum?.genre === 'string' && primaryAlbum.genre.trim()
      ? primaryAlbum.genre.trim().toLowerCase()
      : null;

  const labels: string[] = [];
  if (Array.isArray(primaryAlbum?.labels)) {
    for (const label of primaryAlbum.labels) {
      const name =
        typeof label === 'string'
          ? label.trim()
          : typeof label?.name === 'string'
            ? label.name.trim()
            : '';
      if (name && name !== '-' && name !== '—' && !labels.includes(name)) {
        labels.push(name);
      }
    }
  }

  const durationMs =
    typeof raw.durationMs === 'number' && Number.isFinite(raw.durationMs) && raw.durationMs >= 0
      ? Math.round(raw.durationMs)
      : null;

  const explicit =
    Boolean(raw.explicit) ||
    (typeof raw.contentWarning === 'string' && raw.contentWarning.toLowerCase() === 'explicit');

  const available = raw.available === undefined ? true : Boolean(raw.available);
  const hasClip = Array.isArray(raw.clipIds) && raw.clipIds.length > 0;
  const version = typeof raw.version === 'string' && raw.version.trim() ? raw.version.trim() : null;
  const title =
    typeof raw.title === 'string' && raw.title.trim() ? raw.title.trim() : `Track ${trackId}`;

  return {
    trackId,
    title,
    artists,
    albumId,
    albumTitle,
    albumTrackCount,
    year,
    genre,
    durationMs,
    labels,
    explicit,
    available,
    hasClip,
    version,
  };
}

export async function fetchYmTracksBatch(
  token: string,
  entries: YmLikedEntry[]
): Promise<Array<Omit<StoredMusicTrack, 'ymCredits' | 'likedAt'>>> {
  if (entries.length === 0) return [];
  const results: Array<Omit<StoredMusicTrack, 'ymCredits' | 'likedAt'>> = [];
  const albumByTrackId = new Map(entries.map((e) => [e.trackId, e.albumId]));

  for (let i = 0; i < entries.length; i += YM_BATCH_SIZE) {
    const chunk = entries.slice(i, i + YM_BATCH_SIZE);
    const specs = chunk.map((e) => (e.albumId ? `${e.trackId}:${e.albumId}` : e.trackId));
    const rawTracks = await ymRequest<RawYmTrack[]>('/tracks', token, {
      method: 'POST',
      formData: { 'track-ids': specs.join(',') },
    });

    for (const raw of rawTracks) {
      const fallbackAlbum =
        raw.id !== undefined && raw.id !== null
          ? (albumByTrackId.get(String(raw.id)) ?? null)
          : null;
      const normalized = normalizeRawYmTrack(raw, fallbackAlbum);
      if (normalized) {
        results.push(normalized);
      }
    }
  }

  return results;
}

export async function fetchYmTrackCredits(
  token: string,
  trackId: string
): Promise<Record<string, string[]>> {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const result = await ymRequest<{
        credits?: Array<{ title?: unknown; value?: unknown }>;
      }>(`/tracks/${trackId}/credits`, token);

      const grouped: Record<string, string[]> = {};
      for (const entry of result.credits ?? []) {
        const role = typeof entry.title === 'string' ? entry.title.trim() : '';
        const rawVal = typeof entry.value === 'string' ? entry.value : '';
        if (!role || !rawVal) continue;

        const existing = grouped[role] ?? [];
        for (const part of rawVal.split(',')) {
          const cleaned = part.trim();
          if (cleaned && cleaned !== '-' && cleaned !== '—' && !existing.includes(cleaned)) {
            existing.push(cleaned);
          }
        }
        if (existing.length > 0) {
          grouped[role] = existing;
        }
      }
      return grouped;
    } catch (err) {
      if (err instanceof YandexMusicApiError) {
        if (err.statusCode === 404) return {};
        if (err.statusCode === 401 || err.statusCode === 403 || attempt === 2) {
          throw err;
        }
      } else if (attempt === 2) {
        throw err;
      }
      await new Promise((resolve) => setTimeout(resolve, 400 * 2 ** attempt));
    }
  }
  return {};
}
