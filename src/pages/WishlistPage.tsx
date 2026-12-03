import TierRow from '@/features/wishlist/components/TierRow';
import WishlistItemModal from '@/features/wishlist/components/WishlistItemModal';
import { TIER_DEFINITIONS, wishlistItems } from '@/features/wishlist/data';
import {
  countWishlistOccasions,
  filterWishlistItems,
  groupWishlistByTier,
  summarizeWishlistAvailability,
} from '@/features/wishlist/lib/wishlist';
import {
  AlreadyReservedError,
  type WishlistReservation,
  cancelWishlistReservation,
  fetchWishlistReservations,
  readStoredCancelTokens,
  removeStoredCancelToken,
  reserveWishlistItem,
  saveStoredCancelToken,
} from '@/features/wishlist/lib/wishlist-client';
import type { WishlistFilter, WishlistItem } from '@/features/wishlist/types';
import { getCurrentLang } from '@/i18n';
import { useIntroReveal } from '@/shared/hooks/useIntroReveal';
import PageShell from '@/shared/layout/PageShell';
import { type Session, fetchSession, logout } from '@/shared/lib/auth-client';
import { useWinterTheme } from '@/shared/lib/winterTheme';
import SnowBurst from '@/shared/ui/SnowBurst';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router-dom';

const FILTERS: WishlistFilter[] = ['all', 'birthday', 'new_year'];

function parseOccasionParam(raw: string | null): WishlistFilter {
  if (raw === 'birthday' || raw === 'new_year') return raw;
  return 'all';
}

export default function WishlistPage() {
  const { t, i18n } = useTranslation('wishlist');
  const lang = i18n.resolvedLanguage?.startsWith('en') ? 'en' : getCurrentLang();
  const containerRef = useRef<HTMLDivElement>(null);
  const [searchParams, setSearchParams] = useSearchParams();
  const filter = parseOccasionParam(searchParams.get('occasion'));
  const onlyAvailable = searchParams.get('available') === '1';
  const [selectedItem, setSelectedItem] = useState<WishlistItem | null>(null);
  const [reservationsByItemId, setReservationsByItemId] = useState<
    Record<string, WishlistReservation>
  >({});
  const [cancelTokens, setCancelTokens] = useState<Record<string, string>>(() =>
    readStoredCancelTokens()
  );
  const [session, setSession] = useState<Session | null>(null);
  const [winterMode] = useWinterTheme();
  const [burstKey, setBurstKey] = useState(0);

  const updateSearchParams = (nextFilter: WishlistFilter, nextOnlyAvailable: boolean) => {
    const params: Record<string, string> = {};
    if (nextFilter !== 'all') params.occasion = nextFilter;
    if (nextOnlyAvailable) params.available = '1';
    setSearchParams(params, { replace: true });
  };

  const setFilter = (next: WishlistFilter) => {
    updateSearchParams(next, onlyAvailable);
  };

  const toggleOnlyAvailable = () => {
    updateSearchParams(filter, !onlyAvailable);
  };

  const refreshReservations = useCallback(async () => {
    try {
      const list = await fetchWishlistReservations();
      setReservationsByItemId(Object.fromEntries(list.map((res) => [res.itemId, res])));
    } catch {
      // backend may be offline in static preview; keep board interactive without crashing
    }
  }, []);

  useEffect(() => {
    void refreshReservations();
    fetchSession()
      .then((loaded) => setSession(loaded))
      .catch(() => {});
  }, [refreshReservations]);

  const handleLogout = async () => {
    try {
      await logout();
      setSession((prev) => (prev ? { ...prev, user: null, isOwner: false } : null));
    } catch {
      // ignore transient logout errors
    }
  };

  const handleReserve = async (itemId: string, reservedBy?: string) => {
    try {
      const created = await reserveWishlistItem(itemId, reservedBy);
      setReservationsByItemId((prev) => ({
        ...prev,
        [itemId]: {
          itemId: created.itemId,
          reservedBy: created.reservedBy,
          githubId: created.githubId,
          login: created.login,
          avatarUrl: created.avatarUrl,
          createdAt: created.createdAt,
        },
      }));
      setCancelTokens(saveStoredCancelToken(itemId, created.cancelToken));
      if (winterMode) {
        setBurstKey((prev) => prev + 1);
      }
    } catch (err) {
      if (err instanceof AlreadyReservedError) {
        await refreshReservations();
      }
      throw err;
    }
  };

  const handleCancelReservation = async (itemId: string) => {
    await cancelWishlistReservation(itemId, cancelTokens[itemId]);
    setReservationsByItemId((prev) => {
      const { [itemId]: _, ...rest } = prev;
      return rest;
    });
    setCancelTokens(removeStoredCancelToken(itemId));
  };

  const reservedIds = useMemo(
    () => new Set(Object.keys(reservationsByItemId)),
    [reservationsByItemId]
  );
  const occasionCounts = useMemo(() => countWishlistOccasions(wishlistItems), []);
  const occasionItems = useMemo(() => filterWishlistItems(wishlistItems, filter), [filter]);
  const summary = useMemo(
    () => summarizeWishlistAvailability(occasionItems, reservedIds),
    [occasionItems, reservedIds]
  );
  const filteredItems = useMemo(
    () => filterWishlistItems(wishlistItems, filter, onlyAvailable, reservedIds),
    [filter, onlyAvailable, reservedIds]
  );
  const groupedByTier = useMemo(
    () => groupWishlistByTier(wishlistItems, filter, onlyAvailable, reservedIds),
    [filter, onlyAvailable, reservedIds]
  );

  const visibleTiers = useMemo(
    () =>
      TIER_DEFINITIONS.filter((definition) => {
        if (filter === 'new_year' && definition.tier === 'S+') {
          return groupedByTier[definition.tier].length > 0;
        }
        return true;
      }),
    [filter, groupedByTier]
  );

  useIntroReveal(containerRef);

  const selectedTierDefinition = selectedItem
    ? (TIER_DEFINITIONS.find((def) => def.tier === selectedItem.tier) ?? TIER_DEFINITIONS[0])
    : null;

  const sessionUser = session?.user ?? null;
  const isOwner = Boolean(session?.isOwner);

  return (
    <PageShell className="lg:max-w-4xl 2xl:max-w-4xl">
      <div ref={containerRef}>
        <p data-animate="intro" className="prose-landing mb-6">
          <Link to="/">{t('nav.back', { ns: 'common' })}</Link>
        </p>

        <section data-animate="intro" className="prose-landing">
          <h3>{t('title')}</h3>
          <p>{t('description')}</p>
        </section>

        <div
          data-animate="intro"
          className="mt-4 mb-5 flex flex-wrap items-center justify-between gap-3 text-sm"
        >
          <nav aria-label={t('filters.ariaLabel')} className="flex flex-wrap gap-x-3 gap-y-2">
            {FILTERS.map((key) => {
              const active = filter === key;
              const count = occasionCounts[key];
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setFilter(key)}
                  className={
                    active
                      ? 'text-primary transition-colors'
                      : key === 'new_year' && winterMode
                        ? 'text-sky-300/90 transition-colors hover:text-sky-200'
                        : 'text-foreground/85 transition-colors hover:text-primary'
                  }
                >
                  [
                  {key === 'new_year' && winterMode
                    ? `❄ ${t(`filters.${key}`)}`
                    : t(`filters.${key}`)}
                  {count > 0 ? ` · ${count}` : ''}]
                </button>
              );
            })}
            <button
              type="button"
              aria-pressed={onlyAvailable}
              onClick={toggleOnlyAvailable}
              className={
                onlyAvailable
                  ? 'text-primary transition-colors'
                  : 'text-muted-foreground transition-colors hover:text-primary'
              }
            >
              [{t('filters.onlyAvailable')}]
            </button>
          </nav>

          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            {sessionUser ? (
              <>
                <img
                  src={sessionUser.avatarUrl}
                  alt={sessionUser.login}
                  className="size-4 rounded-full"
                />
                <span className="text-foreground/90">@{sessionUser.login}</span>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="transition-colors hover:text-primary"
                >
                  [{t('auth.logout')}]
                </button>
              </>
            ) : (
              <a
                href="/api/auth/github?next=/wishlist"
                className="transition-colors hover:text-primary"
              >
                [{t('auth.loginButton')}]
              </a>
            )}
          </div>
        </div>

        <div
          data-animate="intro"
          className="overflow-hidden rounded-lg border border-border/80 bg-[#181820] shadow-lg"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#11111b] bg-[#24242e] px-3 py-2.5 sm:px-4">
            <span className="text-xs font-bold text-foreground sm:text-sm">{t('boardTitle')}</span>
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground tabular-nums">
              <span>{t('itemsCount', { count: filteredItems.length })}</span>
              <span aria-hidden="true">·</span>
              <span>{t('summary.available', { count: summary.available })}</span>
              {summary.reserved > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-amber-300/90">
                    {t('summary.reserved', { count: summary.reserved })}
                  </span>
                </>
              )}
              {summary.gifted > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-emerald-300/90">
                    {t('summary.gifted', { count: summary.gifted })}
                  </span>
                </>
              )}
            </div>
          </div>

          <div>
            {visibleTiers.map((definition) => (
              <TierRow
                key={definition.tier}
                definition={definition}
                items={groupedByTier[definition.tier]}
                lang={lang}
                reservationsByItemId={reservationsByItemId}
                cancelTokens={cancelTokens}
                sessionUser={sessionUser}
                onSelectItem={setSelectedItem}
              />
            ))}
          </div>
        </div>

        {filteredItems.length === 0 && (
          <p data-animate="intro" className="mt-4 text-xs text-muted-foreground sm:text-sm">
            {t('emptyNotice')}
          </p>
        )}

        <div
          data-animate="intro"
          className="mt-5 grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs text-muted-foreground sm:grid-cols-3"
        >
          {visibleTiers.map((definition) => (
            <div key={definition.tier} className="flex items-center gap-2">
              <span
                className="inline-flex h-4 min-w-5 shrink-0 items-center justify-center rounded-xs px-1 text-[10px] font-bold"
                style={{
                  backgroundColor: definition.backgroundColor,
                  color: definition.textColor,
                }}
              >
                {definition.tier}
              </span>
              <span className="truncate">{t(`tiers.${definition.tier}.hint`)}</span>
            </div>
          ))}
        </div>
      </div>

      {selectedItem && selectedTierDefinition && (
        <WishlistItemModal
          key={selectedItem.id}
          item={selectedItem}
          tierDefinition={selectedTierDefinition}
          lang={lang}
          reservation={reservationsByItemId[selectedItem.id]}
          cancelToken={cancelTokens[selectedItem.id]}
          sessionUser={sessionUser}
          isOwner={isOwner}
          onReserve={handleReserve}
          onCancelReservation={handleCancelReservation}
          onClose={() => setSelectedItem(null)}
        />
      )}

      {winterMode && <SnowBurst burstKey={burstKey} />}
    </PageShell>
  );
}
