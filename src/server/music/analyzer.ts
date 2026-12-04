import type { MusicAlbumStat, MusicAnalysis, MusicTrackSnippet } from '../../features/music/types';
import type { StoredGeniusAlbum, StoredGeniusSong, StoredMusicTrack } from '../db/music';

const SOUND_ENGINEER_ROLES = new Set([
  'Mixing Engineer',
  'Mastering Engineer',
  'Recording Engineer',
  'Mix Engineer',
  'Audio Engineer',
  'Sound Engineer',
  'Vocal Engineer',
  'Engineer',
  'Mastering',
  'Mixing',
  'Additional Recording',
  'Additional Mixing',
  'Assistant Mixing Engineer',
  'Assistant Recording Engineer',
  'Sound Designer',
]);

const VIDEO_DIRECTOR_ROLES = new Set(['Video Director', 'Director', 'Co-Director']);

const COVER_DESIGNER_ROLES = new Set([
  'Artwork',
  'Art Direction',
  'Cover Art',
  'Graphic Design',
  'Graphic Designer',
  'Design',
  'Designer',
  'Illustrator',
  'Cover Design',
  'Album Art',
  'Creative Director',
  'Photography',
  'Photographer',
]);

const GENIUS_PRODUCER_ROLES = new Set([
  'Producers',
  'Producer',
  'Co-Producer',
  'Additional Producer',
  'Executive Producer',
]);

const VERSION_PATTERNS: Array<[string, RegExp]> = [
  ['Remix / Edit', /\b(remix|rework|edit|vip|bootleg|mix)\b/i],
  ['Live', /\b(live|концерт|лайв)\b/i],
  ['Acoustic / Unplugged', /\b(acoustic|unplugged|акустик)\b/i],
  ['Sped Up / Slowed', /\b(sped\s*up|slowed|nightcore|reverb)\b/i],
  ['Instrumental', /\b(instrumental|инструментал|minus)\b/i],
  ['Cover', /\b(cover|кавер)\b/i],
];

function increment(map: Map<string, number>, key: string, delta = 1): void {
  map.set(key, (map.get(key) ?? 0) + delta);
}

function incrementNested(
  map: Map<string, Map<string, number>>,
  outerKey: string,
  innerKey: string,
  delta = 1
): void {
  let inner = map.get(outerKey);
  if (!inner) {
    inner = new Map();
    map.set(outerKey, inner);
  }
  inner.set(innerKey, (inner.get(innerKey) ?? 0) + delta);
}

function topKeys(map: Map<string, number> | undefined, limit: number): string[] {
  if (!map) return [];
  return Array.from(map.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([key]) => key);
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid];
  return Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

function toSnippet(track: StoredMusicTrack): MusicTrackSnippet {
  return {
    id: track.trackId,
    title: track.title,
    artists: track.artists.join(', '),
    durationMs: track.durationMs,
    year: track.year,
  };
}

export function analyzeMusicLibrary(
  tracks: StoredMusicTrack[],
  geniusAlbums: Map<string, StoredGeniusAlbum>,
  geniusSongs: Map<string, StoredGeniusSong>,
  topN = 30
): MusicAnalysis {
  const totalTracks = tracks.length;
  if (totalTracks === 0) {
    return {
      summary: {
        totalTracks: 0,
        uniqueArtists: 0,
        uniqueAlbums: 0,
        totalDurationMs: 0,
        avgDurationMs: null,
        medianDurationMs: null,
        shortestTrack: null,
        longestTrack: null,
        explicitCount: 0,
        unavailableCount: 0,
        collabTrackCount: 0,
        tracksWithClips: 0,
        medianYear: null,
      },
      artists: {
        topByCount: [],
        topByDuration: [],
        topCollaborations: [],
        distribution: {
          artistsWith1Track: 0,
          artistsWith2To4Tracks: 0,
          artistsWith5PlusTracks: 0,
          artistsWith10PlusTracks: 0,
          top5SharePct: 0,
          top10SharePct: 0,
        },
      },
      genres: { tracksWithGenre: 0, uniqueGenres: 0, topGenres: [] },
      eras: {
        tracksWithYear: 0,
        medianYear: null,
        byDecade: [],
        topYears: [],
        oldestTrack: null,
        newestTrack: null,
      },
      albums: { uniqueCount: 0, topAlbums: [], mostCompletedAlbums: [] },
      labels: [],
      ymCredits: {
        tracksWithCredits: 0,
        topMusicAuthors: [],
        topLyricAuthors: [],
        topArtistsWithClips: [],
      },
      geniusCredits: {
        matchedAlbums: 0,
        matchedSongs: 0,
        producers: [],
        soundEngineers: [],
        videoDirectors: [],
        coverDesigners: [],
      },
      versions: [],
      timeline: {
        tracksWithTimestamp: 0,
        earliestLike: null,
        latestLike: null,
        byYear: [],
      },
    };
  }

  const durations: number[] = [];
  let totalDurationMs = 0;
  let shortestTrack: StoredMusicTrack | null = null;
  let longestTrack: StoredMusicTrack | null = null;

  let explicitCount = 0;
  let unavailableCount = 0;
  let collabTrackCount = 0;
  let tracksWithClips = 0;

  const artistCounts = new Map<string, number>();
  const artistDurations = new Map<string, number>();
  const artistSolo = new Map<string, number>();
  const artistCollab = new Map<string, number>();
  const artistGenres = new Map<string, Map<string, number>>();
  const collabPairs = new Map<string, number>();

  const genreCounts = new Map<string, number>();
  const genreArtists = new Map<string, Map<string, number>>();

  const years: number[] = [];
  const yearCounts = new Map<number, number>();
  const decadeCounts = new Map<number, number>();
  let oldestTrack: StoredMusicTrack | null = null;
  let newestTrack: StoredMusicTrack | null = null;

  const albumCounts = new Map<
    string,
    {
      title: string;
      artist: string;
      year: number | null;
      trackCount: number | null;
      count: number;
    }
  >();

  const labelCounts = new Map<string, number>();
  const labelArtists = new Map<string, Map<string, number>>();

  let tracksWithYmCredits = 0;
  const musicAuthorCounts = new Map<string, number>();
  const musicAuthorArtists = new Map<string, Map<string, number>>();
  const lyricAuthorCounts = new Map<string, number>();
  const clipArtistCounts = new Map<string, number>();

  const versionCounts = new Map<string, number>();

  const datedLikes: Array<{ ts: number; iso: string; track: StoredMusicTrack }> = [];
  const likeYearCounts = new Map<number, number>();
  const likeYearArtists = new Map<number, Map<string, number>>();

  const albumTitleById = new Map<string, string>();
  const albumArtistById = new Map<string, string>();
  const albumTrackIdsById = new Map<string, Set<string>>();

  for (const track of tracks) {
    const primaryArtist = track.artists[0] ?? 'Unknown Artist';
    const isCollab = track.artists.length > 1;
    if (isCollab) collabTrackCount++;
    if (track.explicit) explicitCount++;
    if (!track.available) unavailableCount++;

    if (track.durationMs !== null) {
      durations.push(track.durationMs);
      totalDurationMs += track.durationMs;
      if (
        !shortestTrack ||
        track.durationMs < (shortestTrack.durationMs ?? Number.POSITIVE_INFINITY)
      ) {
        shortestTrack = track;
      }
      if (!longestTrack || track.durationMs > (longestTrack.durationMs ?? -1)) {
        longestTrack = track;
      }
    }

    const dur = track.durationMs ?? 0;
    for (const artist of track.artists) {
      increment(artistCounts, artist);
      increment(artistDurations, artist, dur);
      if (isCollab) {
        increment(artistCollab, artist);
      } else {
        increment(artistSolo, artist);
      }
      if (track.genre) {
        incrementNested(artistGenres, artist, track.genre);
      }
    }

    if (isCollab) {
      const sortedUnique = Array.from(new Set(track.artists)).sort();
      for (let i = 0; i < sortedUnique.length; i++) {
        for (let j = i + 1; j < sortedUnique.length; j++) {
          increment(collabPairs, `${sortedUnique[i]} & ${sortedUnique[j]}`);
        }
      }
    }

    if (track.genre) {
      increment(genreCounts, track.genre);
      for (const artist of track.artists) {
        incrementNested(genreArtists, track.genre, artist);
      }
    }

    if (track.year !== null) {
      years.push(track.year);
      yearCounts.set(track.year, (yearCounts.get(track.year) ?? 0) + 1);
      const decade = Math.floor(track.year / 10) * 10;
      decadeCounts.set(decade, (decadeCounts.get(decade) ?? 0) + 1);
      if (!oldestTrack || track.year < (oldestTrack.year ?? 9999)) oldestTrack = track;
      if (!newestTrack || track.year > (newestTrack.year ?? 0)) newestTrack = track;
    }

    if (track.albumTitle) {
      const key = track.albumId ?? `${track.albumTitle}::${primaryArtist}`;
      const current = albumCounts.get(key);
      if (current) {
        current.count += 1;
      } else {
        albumCounts.set(key, {
          title: track.albumTitle,
          artist: primaryArtist,
          year: track.year,
          trackCount: track.albumTrackCount,
          count: 1,
        });
      }
    }

    if (track.albumId) {
      let idSet = albumTrackIdsById.get(track.albumId);
      if (!idSet) {
        idSet = new Set();
        albumTrackIdsById.set(track.albumId, idSet);
      }
      idSet.add(track.trackId);
      if (track.albumTitle && !albumTitleById.has(track.albumId)) {
        albumTitleById.set(track.albumId, track.albumTitle);
        albumArtistById.set(track.albumId, primaryArtist);
      }
    }

    if (track.hasClip) {
      tracksWithClips++;
      for (const artist of track.artists) {
        increment(clipArtistCounts, artist);
      }
    }

    const effectiveLabels = track.labels.length > 0 ? track.labels : (track.ymCredits?.Лейбл ?? []);
    for (const label of effectiveLabels) {
      increment(labelCounts, label);
      incrementNested(labelArtists, label, primaryArtist);
    }

    if (track.ymCredits && Object.keys(track.ymCredits).length > 0) {
      tracksWithYmCredits++;
      for (const author of track.ymCredits['Автор музыки'] ?? []) {
        increment(musicAuthorCounts, author);
        incrementNested(musicAuthorArtists, author, primaryArtist);
      }
      for (const author of track.ymCredits['Автор текста'] ?? []) {
        increment(lyricAuthorCounts, author);
      }
    }

    const combinedTitle = `${track.title} ${track.version ?? ''}`.trim();
    for (const [kind, pattern] of VERSION_PATTERNS) {
      if (pattern.test(combinedTitle)) {
        increment(versionCounts, kind);
      }
    }

    if (track.likedAt) {
      const parsedTs = Date.parse(track.likedAt);
      if (!Number.isNaN(parsedTs)) {
        datedLikes.push({ ts: parsedTs, iso: track.likedAt, track });
        const likeYear = new Date(parsedTs).getUTCFullYear();
        likeYearCounts.set(likeYear, (likeYearCounts.get(likeYear) ?? 0) + 1);
        let yearArtMap = likeYearArtists.get(likeYear);
        if (!yearArtMap) {
          yearArtMap = new Map();
          likeYearArtists.set(likeYear, yearArtMap);
        }
        for (const artist of track.artists) {
          increment(yearArtMap, artist);
        }
      }
    }
  }

  const sortedArtistsByCount = Array.from(artistCounts.entries()).sort((a, b) => b[1] - a[1]);
  const top5Sum = sortedArtistsByCount.slice(0, 5).reduce((acc, [, c]) => acc + c, 0);
  const top10Sum = sortedArtistsByCount.slice(0, 10).reduce((acc, [, c]) => acc + c, 0);

  let artistsWith1 = 0;
  let artistsWith2To4 = 0;
  let artistsWith5Plus = 0;
  let artistsWith10Plus = 0;
  for (const [, count] of sortedArtistsByCount) {
    if (count === 1) artistsWith1++;
    else if (count <= 4) artistsWith2To4++;
    if (count >= 5) artistsWith5Plus++;
    if (count >= 10) artistsWith10Plus++;
  }

  const tracksWithGenre = Array.from(genreCounts.values()).reduce((acc, c) => acc + c, 0);
  const medianYear = median(years);
  const tracksWithYear = years.length;

  const albumEntries = Array.from(albumCounts.values());
  const topAlbums: MusicAlbumStat[] = albumEntries
    .sort((a, b) => b.count - a.count)
    .slice(0, topN)
    .map((alb) => ({
      title: alb.title,
      artist: alb.artist,
      year: alb.year,
      count: alb.count,
      trackCount: alb.trackCount,
      completionPct:
        alb.trackCount && alb.trackCount >= alb.count
          ? Math.round((alb.count / alb.trackCount) * 1000) / 10
          : null,
    }));

  const mostCompletedAlbums: MusicAlbumStat[] = albumEntries
    .filter(
      (alb) =>
        alb.trackCount && alb.trackCount >= 5 && alb.count >= 5 && alb.count <= alb.trackCount
    )
    .map((alb) => ({
      title: alb.title,
      artist: alb.artist,
      year: alb.year,
      count: alb.count,
      trackCount: alb.trackCount,
      completionPct: Math.round((alb.count / (alb.trackCount ?? 1)) * 1000) / 10,
    }))
    .sort((a, b) => (b.completionPct ?? 0) - (a.completionPct ?? 0) || b.count - a.count)
    .slice(0, topN);

  // Genius credits aggregation
  let matchedAlbums = 0;
  let matchedSongs = 0;
  const gProducerCounts = new Map<string, number>();
  const gProducerArtists = new Map<string, Map<string, number>>();
  const gSoundCounts = new Map<string, number>();
  const gSoundRoles = new Map<string, Map<string, number>>();
  const gSoundArtists = new Map<string, Map<string, number>>();
  const gDirectorCounts = new Map<string, number>();
  const gDirectorArtists = new Map<string, Map<string, number>>();
  const coverReleases = new Map<string, Set<string>>();
  const coverTrackIds = new Map<string, Set<string>>();
  const coverExamples = new Map<string, string[]>();

  for (const [ymAlbumId, albumRecord] of geniusAlbums.entries()) {
    if (albumRecord.notFound || !albumRecord.data) continue;
    matchedAlbums++;
    const perfGroups = albumRecord.data.performanceGroups ?? {};
    const seenAlbumDesigners = new Set<string>();
    for (const [role, names] of Object.entries(perfGroups)) {
      if (COVER_DESIGNER_ROLES.has(role)) {
        for (const name of names) seenAlbumDesigners.add(name);
      }
    }
    const labelTitle = albumTitleById.get(ymAlbumId) ?? albumRecord.data.name ?? ymAlbumId;
    const labelArtist = albumArtistById.get(ymAlbumId);
    const releaseLabel = labelArtist ? `${labelArtist} — ${labelTitle}` : labelTitle;
    const albumTrackIds = albumTrackIdsById.get(ymAlbumId) ?? new Set<string>();

    for (const designer of seenAlbumDesigners) {
      let relSet = coverReleases.get(designer);
      if (!relSet) {
        relSet = new Set();
        coverReleases.set(designer, relSet);
      }
      relSet.add(`album:${ymAlbumId}`);

      let tidSet = coverTrackIds.get(designer);
      if (!tidSet) {
        tidSet = new Set();
        coverTrackIds.set(designer, tidSet);
      }
      for (const tid of albumTrackIds) tidSet.add(tid);

      const exList = coverExamples.get(designer) ?? [];
      if (releaseLabel && !exList.includes(releaseLabel)) {
        exList.push(releaseLabel);
        coverExamples.set(designer, exList);
      }
    }
  }

  for (const track of tracks) {
    const gSong = geniusSongs.get(track.trackId);
    if (!gSong || gSong.notFound || !gSong.data) continue;
    matchedSongs++;
    const primaryArtist = track.artists[0] ?? 'Unknown Artist';
    const custom = gSong.data.customPerformances ?? {};

    const prodSet = new Set<string>(gSong.data.producers ?? []);
    for (const role of GENIUS_PRODUCER_ROLES) {
      for (const name of custom[role] ?? []) prodSet.add(name);
    }
    for (const name of prodSet) {
      increment(gProducerCounts, name);
      incrementNested(gProducerArtists, name, primaryArtist);
    }

    const soundSet = new Set<string>();
    for (const role of SOUND_ENGINEER_ROLES) {
      for (const name of custom[role] ?? []) {
        soundSet.add(name);
        incrementNested(gSoundRoles, name, role);
        incrementNested(gSoundArtists, name, primaryArtist);
      }
    }
    for (const name of soundSet) increment(gSoundCounts, name);

    const dirSet = new Set<string>();
    for (const role of VIDEO_DIRECTOR_ROLES) {
      for (const name of custom[role] ?? []) {
        dirSet.add(name);
        incrementNested(gDirectorArtists, name, primaryArtist);
      }
    }
    for (const name of dirSet) increment(gDirectorCounts, name);

    const coverSet = new Set<string>();
    for (const role of COVER_DESIGNER_ROLES) {
      for (const name of custom[role] ?? []) coverSet.add(name);
    }
    if (coverSet.size > 0) {
      const releaseKey = track.albumId ? `album:${track.albumId}` : `song:${track.trackId}`;
      const label = track.albumTitle
        ? `${primaryArtist} — ${track.albumTitle}`
        : `${primaryArtist} — ${track.title}`;
      for (const name of coverSet) {
        let relSet = coverReleases.get(name);
        if (!relSet) {
          relSet = new Set();
          coverReleases.set(name, relSet);
        }
        relSet.add(releaseKey);

        let tidSet = coverTrackIds.get(name);
        if (!tidSet) {
          tidSet = new Set();
          coverTrackIds.set(name, tidSet);
        }
        tidSet.add(track.trackId);

        const exList = coverExamples.get(name) ?? [];
        if (!exList.includes(label)) {
          exList.push(label);
          coverExamples.set(name, exList);
        }
      }
    }
  }

  datedLikes.sort((a, b) => a.ts - b.ts);
  const earliestLike =
    datedLikes.length > 0
      ? { likedAt: datedLikes[0].iso, ...toSnippet(datedLikes[0].track) }
      : null;
  const latestLike =
    datedLikes.length > 0
      ? {
          likedAt: datedLikes[datedLikes.length - 1].iso,
          ...toSnippet(datedLikes[datedLikes.length - 1].track),
        }
      : null;

  return {
    summary: {
      totalTracks,
      uniqueArtists: artistCounts.size,
      uniqueAlbums: albumCounts.size,
      totalDurationMs,
      avgDurationMs: durations.length > 0 ? Math.round(totalDurationMs / durations.length) : null,
      medianDurationMs: median(durations),
      shortestTrack: shortestTrack ? toSnippet(shortestTrack) : null,
      longestTrack: longestTrack ? toSnippet(longestTrack) : null,
      explicitCount,
      unavailableCount,
      collabTrackCount,
      tracksWithClips,
      medianYear,
    },
    artists: {
      topByCount: sortedArtistsByCount.slice(0, topN).map(([name, count]) => ({
        name,
        trackCount: count,
        sharePct: Math.round((count / totalTracks) * 10000) / 100,
        totalDurationMs: artistDurations.get(name) ?? 0,
        soloCount: artistSolo.get(name) ?? 0,
        collabCount: artistCollab.get(name) ?? 0,
        genres: topKeys(artistGenres.get(name), 3),
      })),
      topByDuration: Array.from(artistDurations.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, topN)
        .filter(([, dur]) => dur > 0)
        .map(([name, dur]) => ({
          name,
          totalDurationMs: dur,
          trackCount: artistCounts.get(name) ?? 0,
        })),
      topCollaborations: Array.from(collabPairs.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 15)
        .map(([pair, count]) => ({ pair, count })),
      distribution: {
        artistsWith1Track: artistsWith1,
        artistsWith2To4Tracks: artistsWith2To4,
        artistsWith5PlusTracks: artistsWith5Plus,
        artistsWith10PlusTracks: artistsWith10Plus,
        top5SharePct: Math.round((top5Sum / totalTracks) * 10000) / 100,
        top10SharePct: Math.round((top10Sum / totalTracks) * 10000) / 100,
      },
    },
    genres: {
      tracksWithGenre,
      uniqueGenres: genreCounts.size,
      topGenres: Array.from(genreCounts.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, topN)
        .map(([genre, count]) => ({
          genre,
          count,
          sharePct: tracksWithGenre > 0 ? Math.round((count / tracksWithGenre) * 10000) / 100 : 0,
          topArtists: topKeys(genreArtists.get(genre), 3),
        })),
    },
    eras: {
      tracksWithYear,
      medianYear,
      byDecade: Array.from(decadeCounts.entries())
        .sort((a, b) => a[0] - b[0])
        .map(([decade, count]) => ({
          decade: `${decade}s`,
          count,
          sharePct: tracksWithYear > 0 ? Math.round((count / tracksWithYear) * 10000) / 100 : 0,
        })),
      topYears: Array.from(yearCounts.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 10)
        .map(([year, count]) => ({ year, count })),
      oldestTrack: oldestTrack ? toSnippet(oldestTrack) : null,
      newestTrack: newestTrack ? toSnippet(newestTrack) : null,
    },
    albums: {
      uniqueCount: albumCounts.size,
      topAlbums,
      mostCompletedAlbums,
    },
    labels: Array.from(labelCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, topN)
      .map(([label, count]) => ({
        label,
        count,
        topArtists: topKeys(labelArtists.get(label), 3),
      })),
    ymCredits: {
      tracksWithCredits: tracksWithYmCredits,
      topMusicAuthors: Array.from(musicAuthorCounts.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, topN)
        .map(([name, count]) => ({
          name,
          count,
          topArtists: topKeys(musicAuthorArtists.get(name), 3),
        })),
      topLyricAuthors: Array.from(lyricAuthorCounts.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, topN)
        .map(([name, count]) => ({ name, count })),
      topArtistsWithClips: Array.from(clipArtistCounts.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, topN)
        .map(([name, count]) => ({ name, count })),
    },
    geniusCredits: {
      matchedAlbums,
      matchedSongs,
      producers: Array.from(gProducerCounts.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, topN)
        .map(([name, count]) => ({
          name,
          count,
          topArtists: topKeys(gProducerArtists.get(name), 3),
        })),
      soundEngineers: Array.from(gSoundCounts.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, topN)
        .map(([name, count]) => ({
          name,
          count,
          roles: topKeys(gSoundRoles.get(name), 3),
          topArtists: topKeys(gSoundArtists.get(name), 3),
        })),
      videoDirectors: Array.from(gDirectorCounts.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, topN)
        .map(([name, count]) => ({
          name,
          count,
          topArtists: topKeys(gDirectorArtists.get(name), 3),
        })),
      coverDesigners: Array.from(coverReleases.entries())
        .map(([name, releases]) => ({
          name,
          releaseCount: releases.size,
          trackCount: coverTrackIds.get(name)?.size ?? 0,
          examples: (coverExamples.get(name) ?? []).slice(0, 3),
        }))
        .sort((a, b) => b.releaseCount - a.releaseCount || b.trackCount - a.trackCount)
        .slice(0, topN),
    },
    versions: Array.from(versionCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([kind, count]) => ({ kind, count })),
    timeline: {
      tracksWithTimestamp: datedLikes.length,
      earliestLike,
      latestLike,
      byYear: Array.from(likeYearCounts.entries())
        .sort((a, b) => a[0] - b[0])
        .map(([year, count]) => ({
          year,
          count,
          topArtists: topKeys(likeYearArtists.get(year), 3),
        })),
    },
  };
}
