// @vitest-environment node
import { describe, expect, it } from 'vitest';
import type { StoredGeniusAlbum, StoredGeniusSong, StoredMusicTrack } from '../../db/music';
import { analyzeMusicLibrary } from '../analyzer';
import { artistsMatch, titlesMatch } from '../genius-client';

describe('music analyzer and Genius matchers', () => {
  it('matches titles and artists with feat suffixes and case differences', () => {
    expect(titlesMatch('Огней (feat. ATL)', 'ОГНЕЙ')).toBe(true);
    expect(artistsMatch(['SALUKI', 'ATL'], 'SALUKI & ATL')).toBe(true);
    expect(artistsMatch(['Noize MC'], 'Kanye West')).toBe(false);
  });

  it('computes artists, albums, labels, YM credits, Genius credits, and timeline accurately', () => {
    const tracks: StoredMusicTrack[] = [
      {
        trackId: '1',
        title: 'Track One',
        artists: ['Artist A'],
        albumId: 'alb1',
        albumTitle: 'Main Album',
        albumTrackCount: 5,
        year: 2024,
        genre: 'rusrap',
        durationMs: 180_000,
        labels: ['Label One'],
        explicit: true,
        available: true,
        hasClip: true,
        version: null,
        ymCredits: {
          'Автор музыки': ['Prod YM'],
          'Автор текста': ['Writer YM'],
        },
        likedAt: '2024-03-01T10:00:00+03:00',
      },
      {
        trackId: '2',
        title: 'Track Two (Remix)',
        artists: ['Artist A', 'Artist B'],
        albumId: 'alb1',
        albumTitle: 'Main Album',
        albumTrackCount: 5,
        year: 2025,
        genre: 'electronics',
        durationMs: 240_000,
        labels: ['Label One'],
        explicit: false,
        available: true,
        hasClip: false,
        version: 'Remix',
        ymCredits: null,
        likedAt: '2025-05-01T10:00:00+03:00',
      },
    ];

    const geniusAlbums = new Map<string, StoredGeniusAlbum>([
      [
        'alb1',
        {
          ymAlbumId: 'alb1',
          geniusAlbumId: 10,
          notFound: false,
          data: {
            name: 'Main Album',
            performanceGroups: { Artwork: ['Designer X'] },
            tracks: [],
          },
        },
      ],
    ]);

    const geniusSongs = new Map<string, StoredGeniusSong>([
      [
        '1',
        {
          ymTrackId: '1',
          geniusSongId: 101,
          notFound: false,
          data: {
            producers: ['Prod G'],
            customPerformances: {
              'Mixing Engineer': ['Mixer Bob'],
              'Mastering Engineer': ['Mixer Bob'],
              'Video Director': ['Director Kate'],
            },
          },
        },
      ],
      [
        '2',
        {
          ymTrackId: '2',
          geniusSongId: 102,
          notFound: false,
          data: {
            producers: ['Prod G'],
            customPerformances: {
              'Mixing Engineer': ['Mixer Bob'],
              Artwork: ['Designer X'],
            },
          },
        },
      ],
    ]);

    const analysis = analyzeMusicLibrary(tracks, geniusAlbums, geniusSongs, 10);

    expect(analysis.summary.totalTracks).toBe(2);
    expect(analysis.summary.uniqueArtists).toBe(2);
    expect(analysis.summary.explicitCount).toBe(1);
    expect(analysis.summary.collabTrackCount).toBe(1);
    expect(analysis.summary.tracksWithClips).toBe(1);
    expect(analysis.artists.topByCount[0]).toMatchObject({
      name: 'Artist A',
      trackCount: 2,
      soloCount: 1,
      collabCount: 1,
    });
    expect(analysis.artists.topCollaborations[0]).toEqual({
      pair: 'Artist A & Artist B',
      count: 1,
    });
    expect(analysis.albums.topAlbums[0]).toMatchObject({
      title: 'Main Album',
      count: 2,
      trackCount: 5,
      completionPct: 40,
    });
    expect(analysis.ymCredits.topMusicAuthors[0]).toMatchObject({ name: 'Prod YM', count: 1 });
    expect(analysis.geniusCredits.producers[0]).toMatchObject({ name: 'Prod G', count: 2 });
    expect(analysis.geniusCredits.soundEngineers[0]).toMatchObject({ name: 'Mixer Bob', count: 2 });
    expect(analysis.geniusCredits.videoDirectors[0]).toMatchObject({
      name: 'Director Kate',
      count: 1,
    });
    expect(analysis.geniusCredits.coverDesigners[0]).toMatchObject({
      name: 'Designer X',
      releaseCount: 1,
      trackCount: 2,
    });
    expect(analysis.versions[0]).toEqual({ kind: 'Remix / Edit', count: 1 });
    expect(analysis.timeline.byYear).toHaveLength(2);
  });
});
