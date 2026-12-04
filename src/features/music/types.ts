export interface MusicArtistStat {
  name: string;
  trackCount: number;
  sharePct: number;
  totalDurationMs: number;
  soloCount: number;
  collabCount: number;
  genres: string[];
}

export interface MusicCollaborationStat {
  pair: string;
  count: number;
}

export interface MusicGenreStat {
  genre: string;
  count: number;
  sharePct: number;
  topArtists: string[];
}

export interface MusicDecadeStat {
  decade: string;
  count: number;
  sharePct: number;
}

export interface MusicYearStat {
  year: number;
  count: number;
}

export interface MusicAlbumStat {
  title: string;
  artist: string;
  year: number | null;
  count: number;
  trackCount: number | null;
  completionPct: number | null;
}

export interface MusicLabelStat {
  label: string;
  count: number;
  topArtists: string[];
}

export interface MusicAuthorStat {
  name: string;
  count: number;
  topArtists: string[];
}

export interface MusicLyricAuthorStat {
  name: string;
  count: number;
}

export interface MusicSoundEngineerStat {
  name: string;
  count: number;
  roles: string[];
  topArtists: string[];
}

export interface MusicDirectorStat {
  name: string;
  count: number;
  topArtists: string[];
}

export interface MusicCoverDesignerStat {
  name: string;
  releaseCount: number;
  trackCount: number;
  examples: string[];
}

export interface MusicVersionStat {
  kind: string;
  count: number;
}

export interface MusicTimelineYearStat {
  year: number;
  count: number;
  topArtists: string[];
}

export interface MusicTrackSnippet {
  id: string;
  title: string;
  artists: string;
  durationMs: number | null;
  year: number | null;
}

export interface MusicAnalysis {
  summary: {
    totalTracks: number;
    uniqueArtists: number;
    uniqueAlbums: number;
    totalDurationMs: number;
    avgDurationMs: number | null;
    medianDurationMs: number | null;
    shortestTrack: MusicTrackSnippet | null;
    longestTrack: MusicTrackSnippet | null;
    explicitCount: number;
    unavailableCount: number;
    collabTrackCount: number;
    tracksWithClips: number;
    medianYear: number | null;
  };
  artists: {
    topByCount: MusicArtistStat[];
    topByDuration: Array<{ name: string; totalDurationMs: number; trackCount: number }>;
    topCollaborations: MusicCollaborationStat[];
    distribution: {
      artistsWith1Track: number;
      artistsWith2To4Tracks: number;
      artistsWith5PlusTracks: number;
      artistsWith10PlusTracks: number;
      top5SharePct: number;
      top10SharePct: number;
    };
  };
  genres: {
    tracksWithGenre: number;
    uniqueGenres: number;
    topGenres: MusicGenreStat[];
  };
  eras: {
    tracksWithYear: number;
    medianYear: number | null;
    byDecade: MusicDecadeStat[];
    topYears: MusicYearStat[];
    oldestTrack: MusicTrackSnippet | null;
    newestTrack: MusicTrackSnippet | null;
  };
  albums: {
    uniqueCount: number;
    topAlbums: MusicAlbumStat[];
    mostCompletedAlbums: MusicAlbumStat[];
  };
  labels: MusicLabelStat[];
  ymCredits: {
    tracksWithCredits: number;
    topMusicAuthors: MusicAuthorStat[];
    topLyricAuthors: MusicLyricAuthorStat[];
    topArtistsWithClips: Array<{ name: string; count: number }>;
  };
  geniusCredits: {
    matchedAlbums: number;
    matchedSongs: number;
    producers: MusicAuthorStat[];
    soundEngineers: MusicSoundEngineerStat[];
    videoDirectors: MusicDirectorStat[];
    coverDesigners: MusicCoverDesignerStat[];
  };
  versions: MusicVersionStat[];
  timeline: {
    tracksWithTimestamp: number;
    earliestLike: (MusicTrackSnippet & { likedAt: string }) | null;
    latestLike: (MusicTrackSnippet & { likedAt: string }) | null;
    byYear: MusicTimelineYearStat[];
  };
}

export type MusicSyncState = 'idle' | 'syncing' | 'error';

export interface MusicSyncInfo {
  state: MusicSyncState;
  stage: string | null;
  revision: number | null;
  syncedAt: string | null;
  error: string | null;
}

export interface MusicApiResponse {
  available: boolean;
  analysis: MusicAnalysis | null;
  sync: MusicSyncInfo;
  isOwner: boolean;
}
