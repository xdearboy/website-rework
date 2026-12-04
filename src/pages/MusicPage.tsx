import type { MusicAnalysis } from '@/features/music/types';
import { useMusicStats } from '@/features/music/useMusicStats';
import { getCurrentLang } from '@/i18n';
import { useIntroReveal } from '@/shared/hooks/useIntroReveal';
import PageShell from '@/shared/layout/PageShell';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

type MusicTab = 'overview' | 'albums' | 'credits';
type ArtistSortMode = 'count' | 'duration';

function formatHours(ms: number, lang: 'ru' | 'en'): string {
  const totalMinutes = Math.round(ms / 60_000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (lang === 'ru') {
    return hours > 0 ? `${hours} ч ${String(minutes).padStart(2, '0')} м` : `${minutes} м`;
  }
  return hours > 0 ? `${hours}h ${String(minutes).padStart(2, '0')}m` : `${minutes}m`;
}

function MeterRow({
  rank,
  label,
  meta,
  valueLabel,
  pct,
}: {
  rank?: number;
  label: string;
  meta?: string;
  valueLabel: string;
  pct: number;
}) {
  return (
    <div className="border-border/60 border-b py-2.5 last:border-0">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
        <span className="flex min-w-0 items-baseline gap-2">
          {rank !== undefined && (
            <span className="w-6 shrink-0 tabular-nums text-muted-foreground text-xs">{rank}.</span>
          )}
          <span className="truncate font-medium">{label}</span>
          {meta && <span className="truncate text-muted-foreground text-xs">{meta}</span>}
        </span>
        <span className="shrink-0 tabular-nums text-muted-foreground text-xs sm:text-sm">
          {valueLabel}
        </span>
      </div>
      <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-muted">
        <div
          className="h-full rounded-full bg-primary/80 transition-all duration-300"
          style={{ width: `${Math.max(2, Math.min(100, pct))}%` }}
        />
      </div>
    </div>
  );
}

function StatBox({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-md border border-border/60 bg-card/30 px-3 py-2">
      <div className="tabular-nums font-semibold text-base sm:text-lg">{value}</div>
      <div className="text-muted-foreground text-xs">{label}</div>
    </div>
  );
}

function OverviewTab({ analysis, lang }: { analysis: MusicAnalysis; lang: 'ru' | 'en' }) {
  const { t } = useTranslation('music');
  const [artistMode, setArtistMode] = useState<ArtistSortMode>('count');

  const topArtists =
    artistMode === 'count' ? analysis.artists.topByCount : analysis.artists.topByDuration;
  const maxArtistVal =
    artistMode === 'count'
      ? (analysis.artists.topByCount[0]?.trackCount ?? 1)
      : (analysis.artists.topByDuration[0]?.totalDurationMs ?? 1);
  const maxGenreVal = analysis.genres.topGenres[0]?.count ?? 1;
  const maxDecadeVal = Math.max(...analysis.eras.byDecade.map((d) => d.count), 1);
  const maxTimelineVal = Math.max(...analysis.timeline.byYear.map((y) => y.count), 1);

  return (
    <div className="space-y-8">
      <section>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <p className="m-0">
            <strong>{t('sections.topArtists')}</strong>
          </p>
          <div className="flex items-center gap-1 text-xs">
            <button
              type="button"
              onClick={() => setArtistMode('count')}
              className={`rounded border px-2 py-0.5 transition-colors ${
                artistMode === 'count'
                  ? 'border-primary bg-primary/15 text-foreground'
                  : 'border-border/60 text-muted-foreground hover:text-foreground'
              }`}
            >
              {t('sections.artistModeCount')}
            </button>
            <button
              type="button"
              onClick={() => setArtistMode('duration')}
              className={`rounded border px-2 py-0.5 transition-colors ${
                artistMode === 'duration'
                  ? 'border-primary bg-primary/15 text-foreground'
                  : 'border-border/60 text-muted-foreground hover:text-foreground'
              }`}
            >
              {t('sections.artistModeDuration')}
            </button>
          </div>
        </div>
        <p className="mb-3 text-muted-foreground text-xs">
          {t('sections.concentration', {
            top5: analysis.artists.distribution.top5SharePct,
            top10: analysis.artists.distribution.top10SharePct,
            core: analysis.artists.distribution.artistsWith10PlusTracks,
            one: analysis.artists.distribution.artistsWith1Track,
          })}
        </p>

        <div className="text-sm">
          {artistMode === 'count'
            ? analysis.artists.topByCount.slice(0, 20).map((artist, idx) => (
                <MeterRow
                  key={artist.name}
                  rank={idx + 1}
                  label={artist.name}
                  meta={t('sections.soloCollab', {
                    solo: artist.soloCount,
                    collab: artist.collabCount,
                  })}
                  valueLabel={`${t('sections.tracksCount', { count: artist.trackCount })} (${artist.sharePct}%)`}
                  pct={(artist.trackCount / maxArtistVal) * 100}
                />
              ))
            : analysis.artists.topByDuration
                .slice(0, 20)
                .map((artist, idx) => (
                  <MeterRow
                    key={artist.name}
                    rank={idx + 1}
                    label={artist.name}
                    meta={t('sections.tracksCount', { count: artist.trackCount })}
                    valueLabel={formatHours(artist.totalDurationMs, lang)}
                    pct={(artist.totalDurationMs / maxArtistVal) * 100}
                  />
                ))}
        </div>
        {topArtists.length === 0 && <p className="text-muted-foreground text-xs">—</p>}
      </section>

      {analysis.artists.topCollaborations.length > 0 && (
        <section>
          <p className="mb-2">
            <strong>{t('sections.topCollabs')}</strong>
          </p>
          <div className="grid gap-2 text-sm sm:grid-cols-2">
            {analysis.artists.topCollaborations.slice(0, 10).map((item) => (
              <div
                key={item.pair}
                className="flex items-baseline justify-between gap-2 rounded border border-border/60 px-3 py-1.5"
              >
                <span className="truncate">{item.pair}</span>
                <span className="shrink-0 tabular-nums text-muted-foreground text-xs">
                  {t('sections.tracksCount', { count: item.count })}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {analysis.genres.topGenres.length > 0 && (
        <section>
          <p className="mb-2">
            <strong>{t('sections.genres')}</strong>
          </p>
          <div className="text-sm">
            {analysis.genres.topGenres.slice(0, 15).map((genre, idx) => (
              <MeterRow
                key={genre.genre}
                rank={idx + 1}
                label={genre.genre}
                meta={genre.topArtists.join(', ')}
                valueLabel={`${genre.count} (${genre.sharePct}%)`}
                pct={(genre.count / maxGenreVal) * 100}
              />
            ))}
          </div>
        </section>
      )}

      {analysis.eras.byDecade.length > 0 && (
        <section>
          <p className="mb-2">
            <strong>{t('sections.eras')}</strong>
          </p>
          <div className="text-sm">
            {analysis.eras.byDecade.map((dec) => (
              <MeterRow
                key={dec.decade}
                label={dec.decade}
                valueLabel={`${dec.count} (${dec.sharePct}%)`}
                pct={(dec.count / maxDecadeVal) * 100}
              />
            ))}
          </div>
        </section>
      )}

      {analysis.timeline.byYear.length > 0 && (
        <section>
          <p className="mb-1">
            <strong>{t('sections.timeline')}</strong>
          </p>
          {analysis.timeline.earliestLike && analysis.timeline.latestLike && (
            <p className="mb-3 text-muted-foreground text-xs">
              {t('sections.earliestLike')} {analysis.timeline.earliestLike.likedAt.slice(0, 10)} (
              {analysis.timeline.earliestLike.artists} — {analysis.timeline.earliestLike.title}) ·{' '}
              {t('sections.latestLike')} {analysis.timeline.latestLike.likedAt.slice(0, 10)} (
              {analysis.timeline.latestLike.artists} — {analysis.timeline.latestLike.title})
            </p>
          )}
          <div className="text-sm">
            {analysis.timeline.byYear.map((row) => (
              <MeterRow
                key={row.year}
                label={String(row.year)}
                meta={row.topArtists.join(', ')}
                valueLabel={t('sections.tracksCount', { count: row.count })}
                pct={(row.count / maxTimelineVal) * 100}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function AlbumsTab({ analysis }: { analysis: MusicAnalysis }) {
  const { t } = useTranslation('music');
  const maxAlbum = analysis.albums.topAlbums[0]?.count ?? 1;
  const maxLabel = analysis.labels[0]?.count ?? 1;

  return (
    <div className="space-y-8">
      <section>
        <p className="mb-2">
          <strong>{t('sections.topAlbums')}</strong>
        </p>
        <div className="text-sm">
          {analysis.albums.topAlbums.slice(0, 25).map((alb, idx) => {
            const coverage =
              alb.completionPct !== null && alb.trackCount !== null
                ? `${alb.count}/${alb.trackCount} (${alb.completionPct}%)`
                : t('sections.tracksCount', { count: alb.count });
            return (
              <MeterRow
                key={`${alb.title}-${alb.artist}-${idx}`}
                rank={idx + 1}
                label={alb.title}
                meta={`${alb.artist}${alb.year ? ` · ${alb.year}` : ''}`}
                valueLabel={coverage}
                pct={alb.completionPct ?? (alb.count / maxAlbum) * 100}
              />
            );
          })}
        </div>
      </section>

      {analysis.albums.mostCompletedAlbums.length > 0 && (
        <section>
          <p className="mb-2">
            <strong>{t('sections.completedAlbums')}</strong>
          </p>
          <div className="grid gap-2 text-sm sm:grid-cols-2">
            {analysis.albums.mostCompletedAlbums.slice(0, 16).map((alb, idx) => (
              <div
                key={`${alb.title}-${alb.artist}-${idx}`}
                className="flex items-baseline justify-between gap-2 rounded border border-border/60 px-3 py-1.5"
              >
                <span className="min-w-0 truncate">
                  {alb.artist} — {alb.title}
                </span>
                <span className="shrink-0 tabular-nums text-emerald-400 text-xs">
                  {alb.count}/{alb.trackCount} ({alb.completionPct}%)
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {analysis.labels.length > 0 && (
        <section>
          <p className="mb-2">
            <strong>{t('sections.labels')}</strong>
          </p>
          <div className="text-sm">
            {analysis.labels.slice(0, 20).map((item, idx) => (
              <MeterRow
                key={item.label}
                rank={idx + 1}
                label={item.label}
                meta={item.topArtists.join(', ')}
                valueLabel={t('sections.tracksCount', { count: item.count })}
                pct={(item.count / maxLabel) * 100}
              />
            ))}
          </div>
        </section>
      )}

      {analysis.versions.length > 0 && (
        <section>
          <p className="mb-2">
            <strong>{t('sections.versions')}</strong>
          </p>
          <div className="flex flex-wrap gap-2 text-xs">
            {analysis.versions.map((ver) => (
              <span
                key={ver.kind}
                className="rounded border border-border/60 px-2.5 py-1 tabular-nums"
              >
                {ver.kind}: {ver.count}
              </span>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function CreditsTab({ analysis }: { analysis: MusicAnalysis }) {
  const { t } = useTranslation('music');
  const { geniusCredits, ymCredits } = analysis;

  const maxProd = geniusCredits.producers[0]?.count ?? 1;
  const maxEng = geniusCredits.soundEngineers[0]?.count ?? 1;
  const maxDir = geniusCredits.videoDirectors[0]?.count ?? 1;
  const maxCov = geniusCredits.coverDesigners[0]?.releaseCount ?? 1;
  const maxYmMusic = ymCredits.topMusicAuthors[0]?.count ?? 1;

  return (
    <div className="space-y-8">
      {(geniusCredits.matchedAlbums > 0 || geniusCredits.matchedSongs > 0) && (
        <p className="text-muted-foreground text-xs">
          {t('sections.geniusNote', {
            albums: geniusCredits.matchedAlbums,
            songs: geniusCredits.matchedSongs,
          })}
        </p>
      )}

      {geniusCredits.soundEngineers.length > 0 && (
        <section>
          <p className="mb-2">
            <strong>{t('sections.soundEngineers')}</strong>
          </p>
          <div className="text-sm">
            {geniusCredits.soundEngineers.slice(0, 20).map((item, idx) => (
              <MeterRow
                key={item.name}
                rank={idx + 1}
                label={item.name}
                meta={`${item.topArtists.join(', ')} · ${item.roles.join(', ')}`}
                valueLabel={t('sections.tracksCount', { count: item.count })}
                pct={(item.count / maxEng) * 100}
              />
            ))}
          </div>
        </section>
      )}

      {geniusCredits.videoDirectors.length > 0 && (
        <section>
          <p className="mb-2">
            <strong>{t('sections.videoDirectors')}</strong>
          </p>
          <div className="text-sm">
            {geniusCredits.videoDirectors.slice(0, 20).map((item, idx) => (
              <MeterRow
                key={item.name}
                rank={idx + 1}
                label={item.name}
                meta={item.topArtists.join(', ')}
                valueLabel={t('sections.clipsCount', { count: item.count })}
                pct={(item.count / maxDir) * 100}
              />
            ))}
          </div>
        </section>
      )}

      {geniusCredits.coverDesigners.length > 0 && (
        <section>
          <p className="mb-2">
            <strong>{t('sections.coverDesigners')}</strong>
          </p>
          <div className="text-sm">
            {geniusCredits.coverDesigners.slice(0, 20).map((item, idx) => (
              <MeterRow
                key={item.name}
                rank={idx + 1}
                label={item.name}
                meta={item.examples.join(', ')}
                valueLabel={`${t('sections.releasesCount', { count: item.releaseCount })} (${t('sections.tracksCount', { count: item.trackCount })})`}
                pct={(item.releaseCount / maxCov) * 100}
              />
            ))}
          </div>
        </section>
      )}

      {geniusCredits.producers.length > 0 && (
        <section>
          <p className="mb-2">
            <strong>{t('sections.producers')}</strong>
          </p>
          <div className="text-sm">
            {geniusCredits.producers.slice(0, 20).map((item, idx) => (
              <MeterRow
                key={item.name}
                rank={idx + 1}
                label={item.name}
                meta={item.topArtists.join(', ')}
                valueLabel={t('sections.tracksCount', { count: item.count })}
                pct={(item.count / maxProd) * 100}
              />
            ))}
          </div>
        </section>
      )}

      {ymCredits.topMusicAuthors.length > 0 && (
        <section>
          <p className="mb-2">
            <strong>{t('sections.ymMusicAuthors')}</strong>
          </p>
          <div className="text-sm">
            {ymCredits.topMusicAuthors.slice(0, 20).map((item, idx) => (
              <MeterRow
                key={item.name}
                rank={idx + 1}
                label={item.name}
                meta={item.topArtists.join(', ')}
                valueLabel={t('sections.tracksCount', { count: item.count })}
                pct={(item.count / maxYmMusic) * 100}
              />
            ))}
          </div>
        </section>
      )}

      {ymCredits.topLyricAuthors.length > 0 && (
        <section>
          <p className="mb-2">
            <strong>{t('sections.ymLyricAuthors')}</strong>
          </p>
          <div className="grid gap-2 text-sm sm:grid-cols-2">
            {ymCredits.topLyricAuthors.slice(0, 14).map((item) => (
              <div
                key={item.name}
                className="flex items-baseline justify-between gap-2 rounded border border-border/60 px-3 py-1.5"
              >
                <span className="truncate">{item.name}</span>
                <span className="shrink-0 tabular-nums text-muted-foreground text-xs">
                  {t('sections.tracksCount', { count: item.count })}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

export default function MusicPage() {
  const { t } = useTranslation('music');
  const lang = getCurrentLang();
  const containerRef = useRef<HTMLDivElement>(null);
  const { data, loading, syncingRequest, triggerSync } = useMusicStats();
  const [activeTab, setActiveTab] = useState<MusicTab>('overview');

  useIntroReveal(containerRef);

  const analysis = data?.analysis ?? null;
  const sync = data?.sync;
  const isSyncing = sync?.state === 'syncing' || syncingRequest;

  return (
    <PageShell>
      <div ref={containerRef}>
        <p data-animate="intro" className="prose-landing mb-8">
          <Link to="/">{t('nav.back', { ns: 'common' })}</Link>
        </p>

        <section data-animate="intro" className="prose-landing">
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <h3 className="m-0">{t('title')}</h3>
            {data?.isOwner && (
              <button
                type="button"
                disabled={isSyncing}
                onClick={() => void triggerSync(false)}
                className="rounded border border-border/80 px-2.5 py-1 text-xs transition-colors hover:border-primary disabled:opacity-50"
              >
                {isSyncing ? t('sync.syncing') : t('sync.button')}
              </button>
            )}
          </div>
          <p>{t('subtitle')}</p>

          {sync && (
            <p className="text-muted-foreground text-xs">
              {sync.state === 'syncing' && sync.stage
                ? t('sync.stage', { stage: sync.stage })
                : sync.syncedAt
                  ? t('sync.lastSynced', {
                      date: new Date(sync.syncedAt).toLocaleString(
                        lang === 'ru' ? 'ru-RU' : 'en-US'
                      ),
                    })
                  : null}
              {sync.state === 'error' && sync.error && (
                <span className="ml-2 text-destructive">
                  {t('sync.error', { error: sync.error })}
                </span>
              )}
            </p>
          )}

          {loading && <p className="text-muted-foreground text-sm">{t('loading')}</p>}

          {!loading && !analysis && (
            <p className="text-muted-foreground text-sm">{t('unavailable')}</p>
          )}

          {analysis && (
            <>
              <div className="my-6 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <StatBox label={t('stats.tracks')} value={analysis.summary.totalTracks} />
                <StatBox label={t('stats.artists')} value={analysis.summary.uniqueArtists} />
                <StatBox label={t('stats.albums')} value={analysis.summary.uniqueAlbums} />
                <StatBox
                  label={t('stats.hours')}
                  value={formatHours(analysis.summary.totalDurationMs, lang)}
                />
                <StatBox label={t('stats.medianYear')} value={analysis.summary.medianYear ?? '—'} />
                <StatBox label={t('stats.collabs')} value={analysis.summary.collabTrackCount} />
                <StatBox label={t('stats.explicit')} value={analysis.summary.explicitCount} />
                <StatBox label={t('stats.clips')} value={analysis.summary.tracksWithClips} />
              </div>

              <div className="mb-6 flex flex-wrap gap-2 border-border/60 border-b pb-3 text-xs sm:text-sm">
                {(['overview', 'albums', 'credits'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setActiveTab(tab)}
                    className={`rounded border px-3 py-1 transition-colors ${
                      activeTab === tab
                        ? 'border-primary bg-primary/15 text-foreground'
                        : 'border-border/60 text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {t(`tabs.${tab}`)}
                  </button>
                ))}
              </div>

              {activeTab === 'overview' && <OverviewTab analysis={analysis} lang={lang} />}
              {activeTab === 'albums' && <AlbumsTab analysis={analysis} />}
              {activeTab === 'credits' && <CreditsTab analysis={analysis} />}
            </>
          )}
        </section>
      </div>
    </PageShell>
  );
}
