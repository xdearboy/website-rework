import { useTranslation } from 'react-i18next';
import { RPS_CHOICES, type RpsChoice, hashRpsCommit, resolveRpsWinner } from '../lib/rps';

export interface ActiveDuel {
  duelId: string;
  phase: 'waiting' | 'picking' | 'resolved';
  isBot: boolean;
  challengerId: string;
  challengerLabel: string;
  opponentId: string | null;
  opponentLabel: string | null;
  myChoice: RpsChoice | null;
  myNonce: string | null;
  commits: Record<string, string>;
  choices: Record<string, RpsChoice>;
  revealed: boolean;
}

const CHOICE_EMOJI: Record<RpsChoice, string> = {
  rock: '🪨',
  paper: '📄',
  scissors: '✂️',
};

interface RpsDuelBarProps {
  duel: ActiveDuel | null;
  selfId: string;
  connected: boolean;
  onChallengeAll: () => void;
  onChallengeBot: () => void;
  onAccept: (duel: ActiveDuel) => void;
  onCancel: (duel: ActiveDuel) => void;
  onPick: (choice: RpsChoice) => void;
  onClose: () => void;
}

export default function RpsDuelBar({
  duel,
  selfId,
  connected,
  onChallengeAll,
  onChallengeBot,
  onAccept,
  onCancel,
  onPick,
  onClose,
}: RpsDuelBarProps) {
  const { t } = useTranslation('live');

  if (!duel) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 bg-primary/5 px-3 py-2 text-[11px]">
        <span className="font-medium text-foreground/90">{t('rps.title')}</span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={!connected}
            onClick={onChallengeAll}
            className="rounded border border-primary/40 bg-primary/15 px-2 py-0.5 text-primary transition-colors hover:bg-primary/25 disabled:opacity-40"
          >
            {t('rps.challengeAll')}
          </button>
          <button
            type="button"
            onClick={onChallengeBot}
            className="rounded border border-border bg-card/80 px-2 py-0.5 text-foreground/90 transition-colors hover:border-primary/50 hover:text-primary"
          >
            {t('rps.vsCluster')}
          </button>
        </div>
      </div>
    );
  }

  const isChallenger = duel.challengerId === selfId;
  const isParticipant = isChallenger || duel.opponentId === selfId;

  if (duel.phase === 'waiting') {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 bg-primary/5 px-3 py-2 text-[11px]">
        <span className="text-foreground/90">
          {isChallenger ? t('rps.waiting') : t('rps.incoming', { player: duel.challengerLabel })}
        </span>
        <div className="flex items-center gap-1.5">
          {isChallenger ? (
            <>
              <button
                type="button"
                onClick={onChallengeBot}
                className="rounded border border-primary/40 bg-primary/15 px-2 py-0.5 text-primary transition-colors hover:bg-primary/25"
              >
                {t('rps.vsCluster')}
              </button>
              <button
                type="button"
                onClick={() => onCancel(duel)}
                className="rounded border border-border px-2 py-0.5 text-muted-foreground hover:text-foreground"
              >
                {t('rps.cancel')}
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => onAccept(duel)}
              className="rounded border border-primary/50 bg-primary/20 px-2 py-0.5 font-medium text-primary transition-colors hover:bg-primary/30"
            >
              {t('rps.accept')}
            </button>
          )}
        </div>
      </div>
    );
  }

  if (duel.phase === 'picking' && isParticipant) {
    const otherLabel = isChallenger ? duel.opponentLabel : duel.challengerLabel;
    return (
      <div className="space-y-1.5 border-b border-border/60 bg-primary/5 px-3 py-2 text-[11px]">
        <div className="flex items-center justify-between gap-2">
          <span className="text-foreground/90">
            {duel.myChoice
              ? t('rps.waitingPick', { opponent: otherLabel ?? 'rival' })
              : t('rps.pickPrompt', {
                  p1: duel.challengerLabel,
                  p2: duel.opponentLabel ?? 'rival',
                })}
          </span>
          <button
            type="button"
            onClick={() => onCancel(duel)}
            className="text-muted-foreground hover:text-foreground"
          >
            {t('rps.cancel')}
          </button>
        </div>
        {!duel.myChoice && (
          <div className="flex items-center gap-1.5">
            {RPS_CHOICES.map((choice) => (
              <button
                key={choice}
                type="button"
                onClick={() => onPick(choice)}
                className="flex-1 rounded border border-border/80 bg-card/80 px-2 py-1 text-center text-foreground/90 transition-colors hover:border-primary/50 hover:text-primary"
              >
                {CHOICE_EMOJI[choice]} {t(`rps.${choice}`)}
              </button>
            ))}
          </div>
        )}
      </div>
    );
  }

  const p1Choice = duel.choices[duel.challengerId];
  const p2Choice = duel.opponentId ? duel.choices[duel.opponentId] : undefined;
  let resultLine = t('rps.waiting');
  if (p1Choice && p2Choice) {
    const outcome = resolveRpsWinner(p1Choice, p2Choice);
    const label =
      outcome === 'draw'
        ? t('rps.draw')
        : t('rps.won', {
            winner: outcome === 'a' ? duel.challengerLabel : (duel.opponentLabel ?? 'rival'),
          });
    resultLine = `${CHOICE_EMOJI[p1Choice]} vs ${CHOICE_EMOJI[p2Choice]} · ${label}`;
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 bg-primary/10 px-3 py-2 text-[11px]">
      <span className="font-medium text-foreground">{resultLine}</span>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={duel.isBot ? onChallengeBot : onChallengeAll}
          className="rounded border border-primary/40 bg-primary/15 px-2 py-0.5 text-primary hover:bg-primary/25"
        >
          {t('rps.rematch')}
        </button>
        <button
          type="button"
          onClick={onClose}
          className="rounded border border-border px-2 py-0.5 text-muted-foreground hover:text-foreground"
        >
          ✕
        </button>
      </div>
    </div>
  );
}

export function verifyRpsReveal(
  duel: ActiveDuel,
  senderId: string,
  choice: RpsChoice,
  nonce: string
): boolean {
  const expected = duel.commits[senderId];
  return Boolean(expected && hashRpsCommit(choice, nonce) === expected);
}
