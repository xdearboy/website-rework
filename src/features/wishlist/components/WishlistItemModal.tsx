import type { SupportedLanguage } from '@/i18n';
import type { SessionUser } from '@/shared/lib/auth-client';
import ModalPortal from '@/shared/ui/ModalPortal';
import { ExternalLink, Gift, Lock, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { isReservationMine, pickLocalizedText } from '../lib/wishlist';
import {
  AlreadyReservedError,
  ReservationRateLimitError,
  type WishlistReservation,
} from '../lib/wishlist-client';
import type { TierDefinition, WishlistItem } from '../types';

interface WishlistItemModalProps {
  item: WishlistItem;
  tierDefinition: TierDefinition;
  lang: SupportedLanguage;
  reservation: WishlistReservation | undefined;
  cancelToken: string | undefined;
  sessionUser: SessionUser | null;
  isOwner: boolean;
  onReserve: (itemId: string, reservedBy?: string) => Promise<void>;
  onCancelReservation: (itemId: string) => Promise<void>;
  onClose: () => void;
}

export default function WishlistItemModal({
  item,
  tierDefinition,
  lang,
  reservation,
  cancelToken,
  sessionUser,
  isOwner,
  onReserve,
  onCancelReservation,
  onClose,
}: WishlistItemModalProps) {
  const { t } = useTranslation('wishlist');
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [reservedBy, setReservedBy] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const previousFocus =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const dialog = dialogRef.current;
    if (dialog && !dialog.open && typeof dialog.showModal === 'function') {
      dialog.showModal();
    }

    return () => {
      if (dialog?.open && typeof dialog.close === 'function') {
        dialog.close();
      }
      previousFocus?.focus();
    };
  }, []);

  const title = pickLocalizedText(item.title, lang);
  const subtitle = item.subtitle ? pickLocalizedText(item.subtitle, lang) : null;
  const note = item.note ? pickLocalizedText(item.note, lang) : null;

  const isMine = isReservationMine(reservation, sessionUser, cancelToken);
  const canCancel = Boolean(reservation && (isMine || isOwner));

  const handleReserveSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setPending(true);
    setError(null);
    try {
      await onReserve(item.id, reservedBy);
      setReservedBy('');
    } catch (err) {
      if (err instanceof AlreadyReservedError) {
        setError(t('reservation.alreadyReserved'));
      } else if (err instanceof ReservationRateLimitError) {
        setError(t('reservation.rateLimited'));
      } else {
        setError(t('reservation.failed'));
      }
    } finally {
      setPending(false);
    }
  };

  const handleCancelClick = async () => {
    setPending(true);
    setError(null);
    try {
      await onCancelReservation(item.id);
    } catch {
      setError(t('reservation.cancelFailed'));
    } finally {
      setPending(false);
    }
  };

  return (
    <ModalPortal>
      <dialog
        ref={dialogRef}
        className="fixed inset-0 z-50 m-auto max-h-[calc(100dvh-2rem)] w-full max-w-md overflow-visible border-0 bg-transparent p-4 font-mono backdrop:bg-black/80 backdrop:backdrop-blur-xs"
        onCancel={(event) => {
          event.preventDefault();
          onClose();
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape') onClose();
        }}
        onClick={(event) => {
          if (event.target === dialogRef.current) onClose();
        }}
        aria-label={title}
      >
        <div className="relative max-h-[calc(100dvh-2rem)] w-full overflow-y-auto rounded-xl border border-border bg-card text-card-foreground shadow-2xl">
          <button
            type="button"
            onClick={onClose}
            aria-label={t('modal.close')}
            className="absolute top-3 right-3 z-10 flex size-8 items-center justify-center rounded-md bg-black/55 text-white/85 transition-colors hover:bg-black/80 hover:text-white"
          >
            <X className="size-4" />
          </button>

          {item.image ? (
            <div className="aspect-[16/10] w-full overflow-hidden border-b border-border bg-muted">
              <img src={item.image} alt={title} className="h-full w-full object-cover" />
            </div>
          ) : (
            <div className="flex aspect-[16/8] w-full items-center justify-center border-b border-border bg-muted/60">
              <Gift className="size-10 text-primary/70" aria-hidden="true" />
            </div>
          )}

          <div className="space-y-3 p-4 sm:p-5">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className="inline-flex items-center rounded px-2 py-0.5 text-xs font-bold"
                style={{
                  backgroundColor: tierDefinition.backgroundColor,
                  color: tierDefinition.textColor,
                }}
              >
                {tierDefinition.tier}-tier · {t(`tiers.${tierDefinition.tier}.short`)}
              </span>

              {item.occasions.map((occasion) => (
                <span
                  key={occasion}
                  className="rounded border border-border bg-muted/60 px-2 py-0.5 text-xs text-muted-foreground"
                >
                  {t(`occasions.${occasion}`)}
                </span>
              ))}

              {item.gifted && (
                <span className="rounded bg-emerald-500/20 px-2 py-0.5 text-xs font-medium text-emerald-300">
                  {t('card.gifted')}
                </span>
              )}
            </div>

            <div>
              <h4 className="text-base font-bold text-foreground sm:text-lg">{title}</h4>
              {subtitle && <p className="mt-0.5 text-xs text-muted-foreground">{subtitle}</p>}
            </div>

            {note && <p className="text-sm leading-relaxed text-foreground/90">{note}</p>}

            {!item.gifted && (
              <div className="rounded-lg border border-border/80 bg-muted/40 p-3">
                {reservation ? (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs">
                      {reservation.avatarUrl ? (
                        <img
                          src={reservation.avatarUrl}
                          alt={reservation.login ?? ''}
                          className="size-4 shrink-0 rounded-full"
                        />
                      ) : (
                        <Lock className="size-3.5 shrink-0 text-amber-300" aria-hidden="true" />
                      )}
                      <span>
                        {isMine
                          ? t('reservation.statusYours')
                          : reservation.login
                            ? t('reservation.statusGithub', { login: reservation.login })
                            : reservation.reservedBy
                              ? t('reservation.statusNamed', { name: reservation.reservedBy })
                              : t('reservation.statusAnonymous')}
                      </span>
                    </div>

                    {canCancel && (
                      <button
                        type="button"
                        disabled={pending}
                        onClick={handleCancelClick}
                        className="rounded border border-destructive/50 bg-destructive/15 px-2.5 py-1 text-xs font-medium text-destructive transition-colors hover:bg-destructive/25 disabled:opacity-50"
                      >
                        {pending ? t('reservation.cancelling') : t('reservation.cancelButton')}
                      </button>
                    )}
                  </div>
                ) : (
                  <form onSubmit={handleReserveSubmit} className="space-y-2">
                    {sessionUser ? (
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-xs text-foreground/90">
                          <img
                            src={sessionUser.avatarUrl}
                            alt={sessionUser.login}
                            className="size-4 rounded-full"
                          />
                          <span>{t('reservation.asGithub', { login: sessionUser.login })}</span>
                        </div>
                        <button
                          type="submit"
                          disabled={pending}
                          className="shrink-0 rounded border border-primary/60 bg-primary/15 px-3 py-1.5 text-xs font-medium text-primary transition-colors hover:bg-primary/25 disabled:opacity-50"
                        >
                          {pending ? t('reservation.reserving') : t('reservation.reserveButton')}
                        </button>
                      </div>
                    ) : (
                      <>
                        <div className="flex flex-col gap-2 sm:flex-row">
                          <input
                            type="text"
                            maxLength={40}
                            value={reservedBy}
                            onChange={(event) => setReservedBy(event.target.value)}
                            placeholder={t('reservation.namePlaceholder')}
                            aria-label={t('reservation.namePlaceholder')}
                            className="min-w-0 flex-1 rounded border border-border bg-background px-2.5 py-1.5 text-xs text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none"
                          />
                          <button
                            type="submit"
                            disabled={pending}
                            className="shrink-0 rounded border border-primary/60 bg-primary/15 px-3 py-1.5 text-xs font-medium text-primary transition-colors hover:bg-primary/25 disabled:opacity-50"
                          >
                            {pending ? t('reservation.reserving') : t('reservation.reserveButton')}
                          </button>
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
                          <span>{t('reservation.hint')}</span>
                          <a
                            href="/api/auth/github?next=/wishlist"
                            className="text-primary/90 underline underline-offset-2 hover:text-primary"
                          >
                            {t('auth.loginLink')}
                          </a>
                        </div>
                      </>
                    )}
                  </form>
                )}

                {error && <p className="mt-2 text-xs text-destructive">{error}</p>}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/60 pt-3">
              <div className="text-xs text-muted-foreground">
                {item.price ? (
                  <span>
                    {t('modal.price')}:{' '}
                    <strong className="font-semibold text-foreground">{item.price}</strong>
                  </span>
                ) : (
                  <span>{t(`tiers.${tierDefinition.tier}.hint`)}</span>
                )}
              </div>

              {item.url && (
                <a
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-md border border-primary/50 bg-primary/10 px-3 py-1.5 text-xs font-medium text-primary transition-colors hover:bg-primary/20"
                >
                  <span>{t('modal.openLink')}</span>
                  <ExternalLink className="size-3.5" />
                </a>
              )}
            </div>
          </div>
        </div>
      </dialog>
    </ModalPortal>
  );
}
