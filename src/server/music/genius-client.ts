const GENIUS_API_BASE = 'https://genius.com/api';
const GENIUS_TIMEOUT_MS = 12_000;

const NON_ALNUM_RE = /[^\p{L}\p{N}\s]/gu;
const WHITESPACE_RE = /\s+/g;
const FEAT_SUFFIX_RE = /\s*[([](feat\.?|ft\.?|при уч\.?).*?[)\]]/gi;

export interface GeniusAlbumDetails {
  geniusAlbumId: number;
  name: string;
  performanceGroups: Record<string, string[]>;
  tracks: Array<{ id: number; title: string }>;
}

export interface GeniusSongDetails {
  geniusSongId: number;
  producers: string[];
  customPerformances: Record<string, string[]>;
}

export function normalizeMatchText(text: string): string {
  return text
    .toLowerCase()
    .replace(FEAT_SUFFIX_RE, '')
    .replace(NON_ALNUM_RE, ' ')
    .replace(WHITESPACE_RE, ' ')
    .trim();
}

export function titlesMatch(expected: string, candidate: string): boolean {
  const normA = normalizeMatchText(expected);
  const normB = normalizeMatchText(candidate);
  if (!normA || !normB) return false;
  if (normA === normB) return true;
  if (normA.length >= 4 && (normA.includes(normB) || normB.includes(normA))) {
    return true;
  }
  const tokensA = new Set(normA.split(' '));
  const tokensB = new Set(normB.split(' '));
  let shared = 0;
  for (const token of tokensA) {
    if (tokensB.has(token)) shared++;
  }
  return shared / Math.max(tokensA.size, tokensB.size) >= 0.75;
}

export function artistsMatch(expectedArtists: string[], candidateText: string): boolean {
  const normCand = normalizeMatchText(candidateText);
  if (!normCand) return false;
  const candTokens = new Set(normCand.split(' '));

  for (const artist of expectedArtists) {
    const normArt = normalizeMatchText(artist);
    if (!normArt) continue;
    if (normCand.includes(normArt) || normArt.includes(normCand)) {
      return true;
    }
    const artTokens = normArt.split(' ');
    if (artTokens.length > 0 && artTokens.every((token) => candTokens.has(token))) {
      return true;
    }
  }
  return false;
}

async function geniusGet<T>(path: string): Promise<T | null> {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await fetch(`${GENIUS_API_BASE}${path}`, {
        headers: {
          'User-Agent': 'd3vo-music-sync/1.0',
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(GENIUS_TIMEOUT_MS),
      });

      if (response.status === 404) return null;
      if (response.status === 429 || response.status >= 500) {
        if (attempt === 2) return null;
        await new Promise((resolve) => setTimeout(resolve, 800 * 2 ** attempt));
        continue;
      }
      if (!response.ok) return null;
      return (await response.json()) as T;
    } catch {
      if (attempt === 2) return null;
      await new Promise((resolve) => setTimeout(resolve, 500 * 2 ** attempt));
    }
  }
  return null;
}

interface GeniusSearchResponse {
  response?: {
    sections?: Array<{
      hits?: Array<{
        result?: {
          id?: number;
          name?: string;
          title?: string;
          artist?: { name?: string };
          artist_names?: string;
          primary_artist_names?: string;
          primary_artist?: { name?: string };
        };
      }>;
    }>;
  };
}

export async function searchGeniusAlbumId(
  albumTitle: string,
  artists: string[]
): Promise<number | null> {
  const query = encodeURIComponent(`${artists[0] ?? ''} ${albumTitle}`.trim());
  const payload = await geniusGet<GeniusSearchResponse>(`/search/album?q=${query}`);
  for (const section of payload?.response?.sections ?? []) {
    for (const hit of section.hits ?? []) {
      const res = hit.result;
      if (!res?.id) continue;
      const candTitle = res.name ?? '';
      const candArtist = res.artist?.name ?? res.primary_artist_names ?? '';
      if (titlesMatch(albumTitle, candTitle) && artistsMatch(artists, candArtist)) {
        return res.id;
      }
    }
  }
  return null;
}

export async function fetchGeniusAlbumDetails(
  geniusAlbumId: number
): Promise<GeniusAlbumDetails | null> {
  const [albumResp, tracksResp] = await Promise.all([
    geniusGet<{
      response?: {
        album?: {
          name?: string;
          performance_groups?: Array<{
            label?: string;
            artists?: Array<{ name?: string }>;
          }>;
        };
      };
    }>(`/albums/${geniusAlbumId}`),
    geniusGet<{
      response?: {
        tracks?: Array<{ song?: { id?: number; title?: string } }>;
      };
    }>(`/albums/${geniusAlbumId}/tracks?per_page=50`),
  ]);

  const albumObj = albumResp?.response?.album;
  if (!albumObj) return null;

  const performanceGroups: Record<string, string[]> = {};
  for (const group of albumObj.performance_groups ?? []) {
    const label = group.label?.trim();
    if (!label) continue;
    const names = (group.artists ?? [])
      .map((a) => a.name?.trim() ?? '')
      .filter((name) => Boolean(name));
    if (names.length > 0) {
      performanceGroups[label] = names;
    }
  }

  const tracks: Array<{ id: number; title: string }> = [];
  for (const item of tracksResp?.response?.tracks ?? []) {
    const song = item.song;
    if (song?.id && song.title) {
      tracks.push({ id: song.id, title: song.title });
    }
  }

  return {
    geniusAlbumId,
    name: albumObj.name ?? '',
    performanceGroups,
    tracks,
  };
}

export async function searchGeniusSongId(title: string, artists: string[]): Promise<number | null> {
  const query = encodeURIComponent(`${artists[0] ?? ''} ${title}`.trim());
  const payload = await geniusGet<GeniusSearchResponse>(`/search/song?q=${query}`);
  for (const section of payload?.response?.sections ?? []) {
    for (const hit of section.hits ?? []) {
      const res = hit.result;
      if (!res?.id) continue;
      const candTitle = res.title ?? '';
      const candArtist =
        res.artist_names ?? res.primary_artist_names ?? res.primary_artist?.name ?? '';
      if (titlesMatch(title, candTitle) && artistsMatch(artists, candArtist)) {
        return res.id;
      }
    }
  }
  return null;
}

export async function fetchGeniusSongDetails(
  geniusSongId: number
): Promise<GeniusSongDetails | null> {
  const resp = await geniusGet<{
    response?: {
      song?: {
        producer_artists?: Array<{ name?: string }>;
        custom_performances?: Array<{
          label?: string;
          artists?: Array<{ name?: string }>;
        }>;
      };
    };
  }>(`/songs/${geniusSongId}`);

  const song = resp?.response?.song;
  if (!song) return null;

  const producers = (song.producer_artists ?? [])
    .map((p) => p.name?.trim() ?? '')
    .filter((name) => Boolean(name));

  const customPerformances: Record<string, string[]> = {};
  for (const entry of song.custom_performances ?? []) {
    const label = entry.label?.trim();
    if (!label) continue;
    const names = (entry.artists ?? [])
      .map((a) => a.name?.trim() ?? '')
      .filter((name) => Boolean(name));
    if (names.length > 0) {
      customPerformances[label] = names;
    }
  }

  return {
    geniusSongId,
    producers,
    customPerformances,
  };
}
