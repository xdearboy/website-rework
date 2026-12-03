import type { SupportedLanguage } from '@/i18n';
import type { SessionUser } from '@/shared/lib/auth-client';
import { Gift } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { isReservationMine, pickLocalizedText } from '../lib/wishlist';
import type { WishlistReservation } from '../lib/wishlist-client';
import type { TierDefinition, WishlistItem } from '../types';

interface TierRowProps {
  definition: TierDefinition;
  items: WishlistItem[];
  lang: SupportedLanguage;
  reservationsByItemId: Record<string, WishlistReservation>;
  cancelTokens: Record<string, string>;
  sessionUser: SessionUser | null;
  onSelectItem: (item: WishlistItem) => void;
}

const DESKTOP_COLUMNS = 5;
const MOBILE_COLUMNS = 2;

export default function TierRow({
  definition,
  items,
  lang,
  reservationsByItemId,
  cancelTokens,
  sessionUser,
  onSelectItem,
}: TierRowProps) {
  const { t } = useTranslation('wishlist');

  const totalDesktopSlots = Math.max(
    DESKTOP_COLUMNS,
    Math.ceil(items.length / DESKTOP_COLUMNS) * DESKTOP_COLUMNS
  );
  const totalMobileSlots = Math.max(
    MOBILE_COLUMNS,
    Math.ceil(items.length / MOBILE_COLUMNS) * MOBILE_COLUMNS
  );

  const fillerIndices = Array.from(
    { length: Math.max(0, totalDesktopSlots - items.length) },
    (_, offset) => items.length + offset
  );

  return (
    <div className="flex border-b border-[#11111b] last:border-b-0">
      <div
        className="flex w-16 shrink-0 flex-col items-center justify-center border-r border-[#11111b] px-1 py-3 select-none sm:w-24"
        style={{ backgroundColor: definition.backgroundColor, color: definition.textColor }}
        title={t(`tiers.${definition.tier}.hint`)}
      >
        <span className="text-lg font-bold tracking-tight sm:text-xl">{definition.tier}</span>
        <span className="mt-0.5 hidden text-center text-[10px] leading-tight font-medium opacity-80 sm:block">
          {t(`tiers.${definition.tier}.short`)}
        </span>
      </div>

      <div className="grid flex-1 grid-cols-2 bg-[#1c1c24] sm:grid-cols-5">
        {items.map((item) => {
          const title = pickLocalizedText(item.title, lang);
          const reservation = reservationsByItemId[item.id];
          const isReservedByMe = isReservationMine(reservation, sessionUser, cancelTokens[item.id]);
          const isTaken = Boolean(item.gifted || reservation);

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectItem(item)}
              className="group relative aspect-[4/3] overflow-hidden border-r border-b border-white/[0.06] bg-[#24242f] text-left transition-colors focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              {item.image ? (
                <img
                  src={item.image}
                  alt={title}
                  loading="lazy"
                  className={`h-full w-full object-cover transition-transform duration-300 group-hover:scale-105 ${
                    isTaken ? 'opacity-45 grayscale' : ''
                  }`}
                />
              ) : (
                <div
                  className={`flex h-full w-full flex-col items-center justify-center gap-1.5 px-2.5 py-2 text-center transition-colors group-hover:bg-[#2c2c3a] ${
                    isTaken ? 'opacity-50' : ''
                  }`}
                >
                  <Gift className="size-4 shrink-0 text-primary/80" aria-hidden="true" />
                  <span className="line-clamp-2 text-xs font-medium text-foreground/95">
                    {title}
                  </span>
                </div>
              )}

              <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/60 to-transparent px-2 pt-5 pb-1.5">
                {item.image && (
                  <p className="line-clamp-1 text-[11px] font-medium text-white">{title}</p>
                )}
                <div className="mt-0.5 flex flex-wrap items-center gap-1 text-[10px] text-white/80">
                  {item.occasions.map((occasion) => (
                    <span
                      key={occasion}
                      className="rounded bg-black/50 px-1 py-0.5 leading-none text-white/85"
                    >
                      {t(`occasionsShort.${occasion}`)}
                    </span>
                  ))}
                  {item.price && (
                    <span className="ml-auto font-medium text-primary/95">{item.price}</span>
                  )}
                </div>
              </div>

              {item.gifted ? (
                <span className="absolute top-1.5 right-1.5 rounded bg-emerald-500/90 px-1.5 py-0.5 text-[10px] font-semibold text-black">
                  {t('card.gifted')}
                </span>
              ) : isReservedByMe ? (
                <span className="absolute top-1.5 right-1.5 rounded bg-primary/90 px-1.5 py-0.5 text-[10px] font-semibold text-primary-foreground">
                  {t('card.reservedByMe')}
                </span>
              ) : reservation ? (
                <span className="absolute top-1.5 right-1.5 rounded bg-amber-400/90 px-1.5 py-0.5 text-[10px] font-semibold text-black">
                  {t('card.reserved')}
                </span>
              ) : null}
            </button>
          );
        })}

        {fillerIndices.map((slotIndex) => (
          <div
            key={`${definition.tier}-empty-${slotIndex}`}
            aria-hidden="true"
            className={`aspect-[4/3] border-r border-b border-white/[0.06] bg-[#1c1c24] ${
              slotIndex < totalMobileSlots ? '' : 'hidden sm:block'
            }`}
          />
        ))}
      </div>
    </div>
  );
}
