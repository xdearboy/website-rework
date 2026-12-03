import { useTranslation } from 'react-i18next';
import { type TttCell, type TttMark, resolveTttOutcome } from '../lib/ttt';

export interface ActiveTttGame {
  gameId: string;
  phase: 'waiting' | 'playing' | 'resolved';
  isBot: boolean;
  playerXId: string;
  playerXLabel: string;
  playerOId: string | null;
  playerOLabel: string | null;
  board: TttCell[];
  turn: TttMark;
}

interface TicTacToeBarProps {
  game: ActiveTttGame | null;
  selfId: string;
  connected: boolean;
  onChallengeAll: () => void;
  onChallengeBot: () => void;
  onAccept: (game: ActiveTttGame) => void;
  onCancel: (game: ActiveTttGame) => void;
  onMove: (index: number) => void;
  onClose: () => void;
}

export default function TicTacToeBar({
  game,
  selfId,
  connected,
  onChallengeAll,
  onChallengeBot,
  onAccept,
  onCancel,
  onMove,
  onClose,
}: TicTacToeBarProps) {
  const { t } = useTranslation('live');

  if (!game) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 bg-primary/5 px-3 py-2 text-[11px]">
        <span className="font-medium text-foreground/90">{t('ttt.title')}</span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={!connected}
            onClick={onChallengeAll}
            className="rounded border border-primary/40 bg-primary/15 px-2 py-0.5 text-primary transition-colors hover:bg-primary/25 disabled:opacity-40"
          >
            {t('ttt.challengeAll')}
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

  const isPlayerX = game.playerXId === selfId;
  const isPlayerO = game.playerOId === selfId;
  const isParticipant = isPlayerX || isPlayerO;
  const myMark: TttMark | null = isPlayerX ? 'X' : isPlayerO ? 'O' : null;

  if (game.phase === 'waiting') {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 bg-primary/5 px-3 py-2 text-[11px]">
        <span className="text-foreground/90">
          {isPlayerX ? t('rps.waiting') : t('ttt.incoming', { player: game.playerXLabel })}
        </span>
        <div className="flex items-center gap-1.5">
          {isPlayerX ? (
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
                onClick={() => onCancel(game)}
                className="rounded border border-border px-2 py-0.5 text-muted-foreground hover:text-foreground"
              >
                {t('rps.cancel')}
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => onAccept(game)}
              className="rounded border border-primary/50 bg-primary/20 px-2 py-0.5 font-medium text-primary transition-colors hover:bg-primary/30"
            >
              {t('rps.accept')}
            </button>
          )}
        </div>
      </div>
    );
  }

  const outcome = resolveTttOutcome(game.board);
  const canPlayTurn = !outcome && isParticipant && myMark === game.turn;
  const turnLabel = game.turn === 'X' ? game.playerXLabel : (game.playerOLabel ?? 'O');
  const statusLine = outcome
    ? outcome === 'draw'
      ? t('rps.draw')
      : t('rps.won', {
          winner: outcome === 'X' ? game.playerXLabel : (game.playerOLabel ?? 'O'),
        })
    : canPlayTurn
      ? t('ttt.yourTurn', { mark: myMark })
      : t('ttt.theirTurn', { player: turnLabel });

  return (
    <div className="flex items-center justify-between gap-3 border-b border-border/60 bg-primary/5 px-3 py-2 text-[11px]">
      <div className="grid grid-cols-3 gap-1">
        {game.board.map((cell, index) => (
          <button
            // biome-ignore lint/suspicious/noArrayIndexKey: fixed 9-cell 3x3 board coordinates
            key={index}
            type="button"
            disabled={!canPlayTurn || cell !== null}
            onClick={() => onMove(index)}
            className={`flex size-7 items-center justify-center rounded border text-xs font-bold transition-colors ${
              cell === 'X'
                ? 'border-primary/40 bg-primary/10 text-primary'
                : cell === 'O'
                  ? 'border-sky-400/40 bg-sky-400/10 text-sky-300'
                  : canPlayTurn
                    ? 'border-border bg-card/80 hover:border-primary/50'
                    : 'border-border/60 bg-background/40 opacity-70'
            }`}
          >
            {cell ?? ''}
          </button>
        ))}
      </div>

      <div className="flex min-w-0 flex-1 flex-col items-end gap-1.5 text-right">
        <span className="font-medium text-foreground">{statusLine}</span>
        <span className="truncate text-[10px] text-muted-foreground">
          X: {game.playerXLabel} · O: {game.playerOLabel ?? '?'}
        </span>
        <div className="flex items-center gap-1.5">
          {outcome ? (
            <>
              <button
                type="button"
                onClick={game.isBot ? onChallengeBot : onChallengeAll}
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
            </>
          ) : (
            <button
              type="button"
              onClick={() => onCancel(game)}
              className="rounded border border-border px-2 py-0.5 text-muted-foreground hover:text-foreground"
            >
              {t('rps.cancel')}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
