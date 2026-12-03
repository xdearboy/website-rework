import { type SessionUser, fetchSession } from '@/shared/lib/auth-client';
import { formatTime } from '@/shared/lib/formatDate';
import { getDocumentHeight, getScrollTop } from '@/shared/lib/smoothScroll';
import ModalPortal from '@/shared/ui/ModalPortal';
import { MessageSquare, MousePointer2, Send, Snowflake, Trash2, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router-dom';
import {
  type LiveChatMessage,
  type LiveClick,
  type LiveCursor,
  type LiveDuelEvent,
  type LivePresenceSnapshot,
  type LiveServerEvent,
  type LiveSnowball,
  type LiveTttEvent,
  buildLiveWebSocketUrl,
  fetchLiveState,
  getOrCreateLiveClientId,
} from '../lib/live-client';
import { type RpsChoice, hashRpsCommit, pickRandomRpsChoice, resolveRpsWinner } from '../lib/rps';
import { createEmptyTttBoard, pickTttBotMove, resolveTttOutcome } from '../lib/ttt';
import RpsDuelBar, { type ActiveDuel, verifyRpsReveal } from './RpsDuelBar';
import TicTacToeBar, { type ActiveTttGame } from './TicTacToeBar';

const EMPTY_PRESENCE: LivePresenceSnapshot = {
  totalOnline: 0,
  guestsCount: 0,
  users: [],
};

const HEARTBEAT_INTERVAL_MS = 25_000;
const CURSOR_THROTTLE_MS = 80;
const CLICK_THROTTLE_MS = 140;
const CURSOR_TTL_MS = 4500;
const CLICK_TTL_MS = 650;
const SNOWBALL_TTL_MS = 750;
const CURSORS_STORAGE_KEY = 'live-cursors-enabled';
const CURSOR_COLORS = ['#cba6f7', '#89dceb', '#a6e3a1', '#fab387', '#f38ba8', '#f9e2af'] as const;
const RECONNECT_DELAYS_MS = [2000, 5000, 15000] as const;

interface TrackedCursor extends LiveCursor {
  lastSeen: number;
}

interface TrackedClick extends LiveClick {
  createdAt: number;
}

interface TrackedSnowball extends LiveSnowball {
  createdAt: number;
}

function computeDocumentPointer(clientX: number, clientY: number): { dx: number; ny: number } {
  const dx = Math.round(clientX - window.innerWidth / 2);
  const ny = Math.max(
    0,
    Math.min(1, Math.round(((getScrollTop() + clientY) / getDocumentHeight()) * 10000) / 10000)
  );
  return { dx, ny };
}

function applyIncomingDuelEvent(prev: ActiveDuel | null, duel: LiveDuelEvent): ActiveDuel | null {
  if (duel.action === 'challenge') {
    if (prev && prev.phase === 'picking') return prev;
    return {
      duelId: duel.duelId,
      phase: 'waiting',
      isBot: false,
      challengerId: duel.senderId,
      challengerLabel: duel.senderLabel,
      opponentId: null,
      opponentLabel: null,
      myChoice: null,
      myNonce: null,
      commits: {},
      choices: {},
      revealed: false,
    };
  }

  if (!prev || prev.duelId !== duel.duelId) return prev;

  if (duel.action === 'cancel') {
    return null;
  }

  if (duel.action === 'accept' && prev.phase === 'waiting' && duel.senderId !== prev.challengerId) {
    return {
      ...prev,
      phase: 'picking',
      opponentId: duel.senderId,
      opponentLabel: duel.senderLabel,
    };
  }

  if (duel.action === 'commit' && duel.commit) {
    return {
      ...prev,
      commits: { ...prev.commits, [duel.senderId]: duel.commit },
    };
  }

  if (duel.action === 'reveal' && duel.choice && duel.nonce) {
    if (!verifyRpsReveal(prev, duel.senderId, duel.choice, duel.nonce)) {
      return prev;
    }
    const nextChoices = { ...prev.choices, [duel.senderId]: duel.choice };
    const bothDone = Boolean(
      nextChoices[prev.challengerId] && prev.opponentId && nextChoices[prev.opponentId]
    );
    return {
      ...prev,
      choices: nextChoices,
      phase: bothDone ? 'resolved' : prev.phase,
    };
  }

  return prev;
}

function applyIncomingTttEvent(
  prev: ActiveTttGame | null,
  ttt: LiveTttEvent
): ActiveTttGame | null {
  if (ttt.action === 'challenge') {
    if (prev && prev.phase === 'playing') return prev;
    return {
      gameId: ttt.gameId,
      phase: 'waiting',
      isBot: false,
      playerXId: ttt.senderId,
      playerXLabel: ttt.senderLabel,
      playerOId: null,
      playerOLabel: null,
      board: createEmptyTttBoard(),
      turn: 'X',
    };
  }

  if (!prev || prev.gameId !== ttt.gameId) return prev;

  if (ttt.action === 'cancel') return null;

  if (ttt.action === 'accept' && prev.phase === 'waiting' && ttt.senderId !== prev.playerXId) {
    return {
      ...prev,
      phase: 'playing',
      playerOId: ttt.senderId,
      playerOLabel: ttt.senderLabel,
    };
  }

  if (ttt.action === 'move' && prev.phase === 'playing' && typeof ttt.index === 'number') {
    const expectedPlayer = prev.turn === 'X' ? prev.playerXId : prev.playerOId;
    if (ttt.senderId !== expectedPlayer || prev.board[ttt.index] !== null) {
      return prev;
    }
    const nextBoard = [...prev.board];
    nextBoard[ttt.index] = prev.turn;
    const outcome = resolveTttOutcome(nextBoard);
    return {
      ...prev,
      board: nextBoard,
      turn: prev.turn === 'X' ? 'O' : 'X',
      phase: outcome ? 'resolved' : 'playing',
    };
  }

  return prev;
}

function colorForCursor(id: string): string {
  let hash = 0;
  for (let i = 0; i < id.length; i++) {
    hash = (hash * 31 + id.charCodeAt(i)) | 0;
  }
  return CURSOR_COLORS[Math.abs(hash) % CURSOR_COLORS.length];
}

function readCursorsPreference(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    return window.localStorage.getItem(CURSORS_STORAGE_KEY) !== '0';
  } catch {
    return true;
  }
}

export default function LiveDock() {
  const { t } = useTranslation('live');
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const [connected, setConnected] = useState(false);
  const [self, setSelf] = useState<SessionUser | null>(null);
  const [isOwner, setIsOwner] = useState(false);
  const [presence, setPresence] = useState<LivePresenceSnapshot>(EMPTY_PRESENCE);
  const [messages, setMessages] = useState<LiveChatMessage[]>([]);
  const [cursors, setCursors] = useState<Record<string, TrackedCursor>>({});
  const [clicks, setClicks] = useState<TrackedClick[]>([]);
  const [snowballs, setSnowballs] = useState<TrackedSnowball[]>([]);
  const [gamesOpen, setGamesOpen] = useState(false);
  const [gameMode, setGameMode] = useState<'rps' | 'ttt'>('rps');
  const [duel, setDuel] = useState<ActiveDuel | null>(null);
  const [tttGame, setTttGame] = useState<ActiveTttGame | null>(null);
  const [gameScore, setGameScore] = useState({ wins: 0, losses: 0, draws: 0 });
  const [snowballMode, setSnowballMode] = useState(false);
  const [showCursors, setShowCursors] = useState<boolean>(readCursorsPreference);
  const [docHeight, setDocHeight] = useState<number>(getDocumentHeight);
  const [unreadCount, setUnreadCount] = useState(0);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const cursorLayerRef = useRef<HTMLDivElement>(null);
  const clientIdRef = useRef<string>('server-client');
  const hydratedRef = useRef(false);
  const prevOnlineRef = useRef(0);
  const openRef = useRef(open);
  openRef.current = open;
  const pathnameRef = useRef(pathname);
  pathnameRef.current = pathname;
  const showCursorsRef = useRef(showCursors);
  showCursorsRef.current = showCursors;
  const snowballModeRef = useRef(snowballMode);
  snowballModeRef.current = snowballMode;
  const feedEndRef = useRef<HTMLDivElement>(null);
  const recordedMatchesRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    let cancelled = false;
    let reconnectAttempt = 0;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let heartbeatTimer: ReturnType<typeof setInterval> | null = null;
    const clientId = getOrCreateLiveClientId();
    clientIdRef.current = clientId;

    // fallback REST hydrate so state renders even if WS handshake fails or lags
    void Promise.all([fetchLiveState().catch(() => null), fetchSession().catch(() => null)]).then(
      ([state, session]) => {
        if (cancelled) return;
        if (state) {
          setPresence(state.presence);
          setMessages(state.messages);
        }
        if (session) {
          setSelf(session.user);
          setIsOwner(session.isOwner);
        }
      }
    );

    const connect = () => {
      if (cancelled || typeof WebSocket === 'undefined') return;
      const ws = new WebSocket(buildLiveWebSocketUrl(pathnameRef.current, clientId));
      wsRef.current = ws;

      ws.addEventListener('open', () => {
        if (cancelled) {
          ws.close();
          return;
        }
        reconnectAttempt = 0;
        setConnected(true);
        if (heartbeatTimer) clearInterval(heartbeatTimer);
        heartbeatTimer = setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'ping', page: pathnameRef.current }));
          }
        }, HEARTBEAT_INTERVAL_MS);
      });

      ws.addEventListener('message', (event) => {
        if (cancelled || typeof event.data !== 'string') return;
        let payload: LiveServerEvent;
        try {
          payload = JSON.parse(event.data) as LiveServerEvent;
        } catch {
          return;
        }

        if (payload.type === 'init') {
          if (payload.selfClientId) {
            clientIdRef.current = payload.selfClientId;
          }
          setSelf(payload.self);
          setIsOwner(payload.isOwner);
          setPresence(payload.presence);
          prevOnlineRef.current = payload.presence.totalOnline;
          hydratedRef.current = true;
          setMessages(payload.messages);
          return;
        }
        if (payload.type === 'presence') {
          if (hydratedRef.current && payload.presence.totalOnline > prevOnlineRef.current) {
            window.dispatchEvent(
              new CustomEvent('site:live-event', {
                detail: { kind: 'join', totalOnline: payload.presence.totalOnline },
              })
            );
          }
          prevOnlineRef.current = payload.presence.totalOnline;
          setPresence(payload.presence);
          return;
        }
        if (payload.type === 'cursor') {
          if (payload.cursor.cursorId === clientIdRef.current) return;
          setCursors((prev) => ({
            ...prev,
            [payload.cursor.cursorId]: {
              ...payload.cursor,
              lastSeen: Date.now(),
            },
          }));
          return;
        }
        if (payload.type === 'click') {
          if (payload.click.cursorId === clientIdRef.current) return;
          setClicks((prev) => [...prev.slice(-11), { ...payload.click, createdAt: Date.now() }]);
          return;
        }
        if (payload.type === 'snowball') {
          if (payload.snowball.cursorId === clientIdRef.current) return;
          setSnowballs((prev) => [
            ...prev.slice(-11),
            { ...payload.snowball, createdAt: Date.now() },
          ]);
          if (payload.snowball.page === pathnameRef.current) {
            const clientX = Math.round(window.innerWidth / 2 + payload.snowball.dx);
            const clientY = Math.round(payload.snowball.ny * getDocumentHeight() - getScrollTop());
            window.dispatchEvent(
              new CustomEvent('site:snowball', {
                detail: { clientX, clientY, label: payload.snowball.label },
              })
            );
          }
          return;
        }
        if (payload.type === 'duel') {
          setDuel((prev) => applyIncomingDuelEvent(prev, payload.duel));
          if (
            payload.duel.action === 'challenge' &&
            payload.duel.senderId !== clientIdRef.current
          ) {
            setGameMode('rps');
            setGamesOpen(true);
            if (!openRef.current) {
              setUnreadCount((prev) => Math.min(99, prev + 1));
            }
          }
          return;
        }
        if (payload.type === 'ttt') {
          setTttGame((prev) => applyIncomingTttEvent(prev, payload.ttt));
          if (payload.ttt.action === 'challenge' && payload.ttt.senderId !== clientIdRef.current) {
            setGameMode('ttt');
            setGamesOpen(true);
            if (!openRef.current) {
              setUnreadCount((prev) => Math.min(99, prev + 1));
            }
          }
          return;
        }
        if (payload.type === 'message') {
          let isNewMessage = false;
          setMessages((prev) => {
            if (prev.some((item) => item.id === payload.message.id)) return prev;
            isNewMessage = true;
            return [...prev.slice(-49), payload.message];
          });
          if (isNewMessage) {
            window.dispatchEvent(
              new CustomEvent('site:live-event', {
                detail: { kind: 'chat', login: payload.message.login },
              })
            );
          }
          if (openRef.current) {
            requestAnimationFrame(() => feedEndRef.current?.scrollIntoView({ behavior: 'smooth' }));
          } else {
            setUnreadCount((prev) => Math.min(99, prev + 1));
          }
          return;
        }
        if (payload.type === 'delete') {
          setMessages((prev) => prev.filter((item) => item.id !== payload.id));
          return;
        }
        if (payload.type === 'error') {
          setError(
            payload.code === 'rate_limited' && payload.retryAfter
              ? t('rateLimited', { seconds: payload.retryAfter })
              : t('sendFailed')
          );
        }
      });

      ws.addEventListener('close', () => {
        if (wsRef.current === ws) wsRef.current = null;
        setConnected(false);
        if (heartbeatTimer) {
          clearInterval(heartbeatTimer);
          heartbeatTimer = null;
        }
        if (cancelled) return;
        const delay =
          RECONNECT_DELAYS_MS[Math.min(reconnectAttempt, RECONNECT_DELAYS_MS.length - 1)];
        reconnectAttempt += 1;
        reconnectTimer = setTimeout(connect, delay);
      });
    };

    connect();

    return () => {
      cancelled = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (heartbeatTimer) clearInterval(heartbeatTimer);
      wsRef.current?.close();
      wsRef.current = null;
    };
  }, [t]);

  useEffect(() => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'ping', page: pathname }));
    }
  }, [pathname]);

  useEffect(() => {
    let lastSentAt = 0;
    let lastClickAt = 0;
    let hasPointer = false;
    let lastClientX = -100;
    let lastClientY = -100;
    let lastSentDx = Number.NaN;
    let lastSentNy = Number.NaN;

    const emitCursor = (clientX: number, clientY: number) => {
      if (!showCursorsRef.current) return;
      const ws = wsRef.current;
      if (!ws || ws.readyState !== WebSocket.OPEN) return;

      const now = Date.now();
      if (now - lastSentAt < CURSOR_THROTTLE_MS) return;

      const { dx, ny } = computeDocumentPointer(clientX, clientY);
      if (dx === lastSentDx && ny === lastSentNy) return;

      lastSentAt = now;
      lastSentDx = dx;
      lastSentNy = ny;
      ws.send(JSON.stringify({ type: 'cursor', dx, ny, page: pathnameRef.current }));
    };

    const handlePointerMove = (event: PointerEvent) => {
      if (event.pointerType === 'touch') return;
      if (
        hasPointer &&
        Math.abs(event.clientX - lastClientX) < 3 &&
        Math.abs(event.clientY - lastClientY) < 3
      ) {
        return;
      }
      hasPointer = true;
      lastClientX = event.clientX;
      lastClientY = event.clientY;
      emitCursor(lastClientX, lastClientY);
    };

    const handlePointerDown = (event: PointerEvent) => {
      if (event.button !== 0) return;
      const throwingSnowball = snowballModeRef.current || event.shiftKey;
      const target = event.target;
      const insideDock = target instanceof Element && Boolean(target.closest('[data-live-dock]'));

      if (throwingSnowball && insideDock) return;

      const ws = wsRef.current;
      const { dx, ny } = computeDocumentPointer(event.clientX, event.clientY);

      if (throwingSnowball) {
        setSnowballs((prev) => [
          ...prev.slice(-11),
          {
            ballId: `local_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            cursorId: clientIdRef.current,
            label: 'you',
            avatarUrl: null,
            page: pathnameRef.current,
            dx,
            ny,
            createdAt: Date.now(),
          },
        ]);
        window.dispatchEvent(
          new CustomEvent('site:snowball', {
            detail: { clientX: event.clientX, clientY: event.clientY, label: 'you' },
          })
        );
        if (ws && ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'snowball', dx, ny, page: pathnameRef.current }));
        }
        return;
      }

      if (!showCursorsRef.current || !ws || ws.readyState !== WebSocket.OPEN) return;

      const now = Date.now();
      if (now - lastClickAt < CLICK_THROTTLE_MS) return;
      lastClickAt = now;

      ws.send(JSON.stringify({ type: 'click', dx, ny, page: pathnameRef.current }));
    };

    const handleScroll = () => {
      if (!hasPointer) return;
      emitCursor(lastClientX, lastClientY);
    };

    const handlePointerLeave = () => {
      hasPointer = false;
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerdown', handlePointerDown, { passive: true });
    window.addEventListener('scroll', handleScroll, { passive: true });
    document.addEventListener('mouseleave', handlePointerLeave);
    const pruneTimer = setInterval(() => {
      const now = Date.now();
      const cursorCutoff = now - CURSOR_TTL_MS;
      const clickCutoff = now - CLICK_TTL_MS;
      const snowballCutoff = now - SNOWBALL_TTL_MS;
      setCursors((prev) => {
        const entries = Object.entries(prev);
        if (entries.length === 0) return prev;
        const active = entries.filter(([, cursor]) => cursor.lastSeen > cursorCutoff);
        if (active.length === entries.length) return prev;
        return Object.fromEntries(active);
      });
      setClicks((prev) => {
        if (prev.length === 0) return prev;
        const active = prev.filter((click) => click.createdAt > clickCutoff);
        return active.length === prev.length ? prev : active;
      });
      setSnowballs((prev) => {
        if (prev.length === 0) return prev;
        const active = prev.filter((ball) => ball.createdAt > snowballCutoff);
        return active.length === prev.length ? prev : active;
      });
    }, 300);

    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('scroll', handleScroll);
      document.removeEventListener('mouseleave', handlePointerLeave);
      clearInterval(pruneTimer);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    setUnreadCount(0);
    feedEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [open]);

  useEffect(() => {
    if (!duel || duel.isBot || duel.phase !== 'picking' || duel.revealed) return;
    if (!duel.myChoice || !duel.myNonce || !duel.opponentId) return;
    if (!duel.commits[duel.challengerId] || !duel.commits[duel.opponentId]) return;

    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return;

    ws.send(
      JSON.stringify({
        type: 'duel',
        duelId: duel.duelId,
        action: 'reveal',
        choice: duel.myChoice,
        nonce: duel.myNonce,
      })
    );
    setDuel((curr) => (curr && curr.duelId === duel.duelId ? { ...curr, revealed: true } : curr));
  }, [duel]);

  useEffect(() => {
    const selfId = clientIdRef.current;

    if (duel && duel.phase === 'resolved' && duel.opponentId) {
      const matchKey = `rps:${duel.duelId}`;
      const isParticipant = duel.challengerId === selfId || duel.opponentId === selfId;
      if (isParticipant && !recordedMatchesRef.current.has(matchKey)) {
        const c1 = duel.choices[duel.challengerId];
        const c2 = duel.choices[duel.opponentId];
        if (c1 && c2) {
          recordedMatchesRef.current.add(matchKey);
          const winner = resolveRpsWinner(c1, c2);
          setGameScore((prev) => {
            if (winner === 'draw') return { ...prev, draws: prev.draws + 1 };
            const iWon =
              (winner === 'a' && duel.challengerId === selfId) ||
              (winner === 'b' && duel.opponentId === selfId);
            return iWon ? { ...prev, wins: prev.wins + 1 } : { ...prev, losses: prev.losses + 1 };
          });
        }
      }
    }

    if (tttGame && tttGame.phase === 'resolved') {
      const matchKey = `ttt:${tttGame.gameId}`;
      const isParticipant = tttGame.playerXId === selfId || tttGame.playerOId === selfId;
      if (isParticipant && !recordedMatchesRef.current.has(matchKey)) {
        const outcome = resolveTttOutcome(tttGame.board);
        if (outcome) {
          recordedMatchesRef.current.add(matchKey);
          setGameScore((prev) => {
            if (outcome === 'draw') return { ...prev, draws: prev.draws + 1 };
            const iWon =
              (outcome === 'X' && tttGame.playerXId === selfId) ||
              (outcome === 'O' && tttGame.playerOId === selfId);
            return iWon ? { ...prev, wins: prev.wins + 1 } : { ...prev, losses: prev.losses + 1 };
          });
        }
      }
    }
  }, [duel, tttGame]);

  const startOnlineChallenge = () => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    const duelId = `duel_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    setGameMode('rps');
    setGamesOpen(true);
    ws.send(JSON.stringify({ type: 'duel', duelId, action: 'challenge' }));
  };

  const startBotChallenge = () => {
    const selfId = clientIdRef.current;
    const selfLabel = self ? `@${self.login}` : 'guest';
    if (duel && !duel.isBot && wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'duel', duelId: duel.duelId, action: 'cancel' }));
    }
    setGameMode('rps');
    setGamesOpen(true);
    setDuel({
      duelId: `bot_${Date.now().toString(36)}`,
      phase: 'picking',
      isBot: true,
      challengerId: selfId,
      challengerLabel: selfLabel,
      opponentId: 'cluster-bot',
      opponentLabel: '@Кластер',
      myChoice: null,
      myNonce: null,
      commits: {},
      choices: {},
      revealed: false,
    });
  };

  const acceptDuel = (targetDuel: ActiveDuel) => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    ws.send(JSON.stringify({ type: 'duel', duelId: targetDuel.duelId, action: 'accept' }));
  };

  const cancelDuel = (targetDuel: ActiveDuel) => {
    if (!targetDuel.isBot && wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({ type: 'duel', duelId: targetDuel.duelId, action: 'cancel' })
      );
    }
    setDuel(null);
  };

  const pickDuelMove = (choice: RpsChoice) => {
    if (!duel || duel.phase !== 'picking' || duel.myChoice) return;
    const nonce = Math.random().toString(36).slice(2, 10);
    const commit = hashRpsCommit(choice, nonce);

    if (duel.isBot) {
      const duelId = duel.duelId;
      const selfId = clientIdRef.current;
      setDuel((curr) =>
        curr && curr.duelId === duelId ? { ...curr, myChoice: choice, myNonce: nonce } : curr
      );
      window.setTimeout(() => {
        const botChoice = pickRandomRpsChoice();
        setDuel((curr) =>
          curr && curr.duelId === duelId
            ? {
                ...curr,
                phase: 'resolved',
                choices: { [selfId]: choice, 'cluster-bot': botChoice },
              }
            : curr
        );
      }, 320);
      return;
    }

    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    setDuel((curr) =>
      curr && curr.duelId === duel.duelId
        ? {
            ...curr,
            myChoice: choice,
            myNonce: nonce,
            commits: { ...curr.commits, [clientIdRef.current]: commit },
          }
        : curr
    );
    ws.send(JSON.stringify({ type: 'duel', duelId: duel.duelId, action: 'commit', commit }));
  };

  const startOnlineTtt = () => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    const gameId = `ttt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    setGameMode('ttt');
    setGamesOpen(true);
    ws.send(JSON.stringify({ type: 'ttt', gameId, action: 'challenge' }));
  };

  const startBotTtt = () => {
    const selfId = clientIdRef.current;
    const selfLabel = self ? `@${self.login}` : 'guest';
    if (tttGame && !tttGame.isBot && wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'ttt', gameId: tttGame.gameId, action: 'cancel' }));
    }
    setGameMode('ttt');
    setGamesOpen(true);
    setTttGame({
      gameId: `tbot_${Date.now().toString(36)}`,
      phase: 'playing',
      isBot: true,
      playerXId: selfId,
      playerXLabel: selfLabel,
      playerOId: 'cluster-bot',
      playerOLabel: '@Кластер',
      board: createEmptyTttBoard(),
      turn: 'X',
    });
  };

  const acceptTtt = (targetGame: ActiveTttGame) => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    ws.send(JSON.stringify({ type: 'ttt', gameId: targetGame.gameId, action: 'accept' }));
  };

  const cancelTtt = (targetGame: ActiveTttGame) => {
    if (!targetGame.isBot && wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({ type: 'ttt', gameId: targetGame.gameId, action: 'cancel' })
      );
    }
    setTttGame(null);
  };

  const makeTttMove = (index: number) => {
    if (!tttGame || tttGame.phase !== 'playing' || tttGame.board[index] !== null) return;
    if (tttGame.isBot) {
      if (tttGame.turn !== 'X') return;
      const gameId = tttGame.gameId;
      const nextBoard = [...tttGame.board];
      nextBoard[index] = 'X';
      const firstOutcome = resolveTttOutcome(nextBoard);
      setTttGame((curr) =>
        curr && curr.gameId === gameId
          ? {
              ...curr,
              board: nextBoard,
              turn: 'O',
              phase: firstOutcome ? 'resolved' : 'playing',
            }
          : curr
      );
      if (firstOutcome) return;

      window.setTimeout(() => {
        const botIdx = pickTttBotMove(nextBoard, 'O');
        if (botIdx === null) return;
        const botBoard = [...nextBoard];
        botBoard[botIdx] = 'O';
        const botOutcome = resolveTttOutcome(botBoard);
        setTttGame((curr) =>
          curr && curr.gameId === gameId
            ? {
                ...curr,
                board: botBoard,
                turn: 'X',
                phase: botOutcome ? 'resolved' : 'playing',
              }
            : curr
        );
      }, 280);
      return;
    }

    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    ws.send(JSON.stringify({ type: 'ttt', gameId: tttGame.gameId, action: 'move', index }));
  };

  const toggleCursors = () => {
    setShowCursors((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(CURSORS_STORAGE_KEY, next ? '1' : '0');
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed || !self) return;

    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) {
      setError(t('sendFailed'));
      return;
    }

    setError(null);
    ws.send(JSON.stringify({ type: 'chat', message: trimmed }));
    setDraft('');
  };

  const handleDelete = (id: number) => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    ws.send(JSON.stringify({ type: 'delete', id }));
  };

  const displayOnline = Math.max(presence.totalOnline, connected ? 1 : 0);
  const visibleCursors = showCursors
    ? Object.values(cursors).filter((cursor) => cursor.page === pathname)
    : [];
  const visibleClicks = showCursors ? clicks.filter((click) => click.page === pathname) : [];
  const visibleSnowballs = snowballs.filter((ball) => ball.page === pathname);
  const hasVisiblePointers =
    visibleCursors.length > 0 || visibleClicks.length > 0 || visibleSnowballs.length > 0;

  useEffect(() => {
    if (!hasVisiblePointers) return;

    let rafId = 0;
    let lastScrollY = Number.NaN;
    let lastHeight = getDocumentHeight();
    setDocHeight(lastHeight);

    const syncCursorLayer = () => {
      const nextScrollY = Math.round(getScrollTop());
      if (cursorLayerRef.current && nextScrollY !== lastScrollY) {
        lastScrollY = nextScrollY;
        cursorLayerRef.current.style.transform = `translate3d(0, ${-nextScrollY}px, 0)`;
      }

      const nextHeight = getDocumentHeight();
      if (Math.abs(nextHeight - lastHeight) > 4) {
        lastHeight = nextHeight;
        setDocHeight(nextHeight);
      }

      rafId = window.requestAnimationFrame(syncCursorLayer);
    };

    rafId = window.requestAnimationFrame(syncCursorLayer);
    return () => window.cancelAnimationFrame(rafId);
  }, [hasVisiblePointers]);

  return (
    <ModalPortal>
      {hasVisiblePointers && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-30 overflow-hidden font-mono"
        >
          <div
            ref={cursorLayerRef}
            className="absolute inset-x-0 top-0"
            style={{
              transform: `translate3d(0, ${-Math.round(getScrollTop())}px, 0)`,
            }}
          >
            {visibleSnowballs.map((ball) => {
              const docY = Math.round(ball.ny * docHeight);
              return (
                <div
                  key={ball.ballId}
                  className="snowball-splat pointer-events-none absolute"
                  style={{ left: `calc(50% + ${ball.dx}px)`, top: `${docY}px` }}
                >
                  <svg
                    width="28"
                    height="28"
                    viewBox="0 0 14 14"
                    shapeRendering="crispEdges"
                    aria-hidden="true"
                  >
                    <rect x="5" y="1" width="4" height="2" fill="#e0f2fe" />
                    <rect x="3" y="3" width="8" height="4" fill="#cdd6f4" />
                    <rect x="4" y="5" width="6" height="4" fill="#89dceb" />
                    <rect x="1" y="5" width="2" height="2" fill="#b4befe" />
                    <rect x="11" y="4" width="2" height="2" fill="#b4befe" />
                    <rect x="5" y="10" width="2" height="2" fill="#e0f2fe" />
                  </svg>
                </div>
              );
            })}
            {visibleClicks.map((click) => {
              const color = colorForCursor(click.cursorId);
              const docY = Math.round(click.ny * docHeight);
              return (
                <div
                  key={click.clickId}
                  className="cursor-ripple absolute top-0 left-1/2 size-7 rounded-sm border-2"
                  style={{
                    left: `calc(50% + ${click.dx}px)`,
                    top: `${docY}px`,
                    borderColor: color,
                    boxShadow: `0 0 10px ${color}66`,
                  }}
                />
              );
            })}
            {visibleCursors.map((cursor) => {
              const color = colorForCursor(cursor.cursorId);
              const docY = Math.round(cursor.ny * docHeight);
              return (
                <div
                  key={cursor.cursorId}
                  className="absolute top-0 left-1/2 flex items-start gap-1 transition-transform duration-100 ease-linear"
                  style={{
                    transform: `translate3d(${cursor.dx}px, ${docY}px, 0)`,
                  }}
                >
                  <MousePointer2 className="size-4 drop-shadow" style={{ color, fill: color }} />
                  <span
                    className="mt-3 rounded-md px-1.5 py-0.5 text-[10px] font-semibold text-[#11111b] shadow"
                    style={{ backgroundColor: color }}
                  >
                    {cursor.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div
        data-live-dock
        className="fixed right-3 bottom-3 z-40 flex flex-col items-end font-mono sm:right-4 sm:bottom-4"
      >
        {open && (
          <div className="mb-2 flex w-[calc(100vw-24px)] max-w-[350px] flex-col overflow-hidden rounded-xl border border-border bg-card/95 text-xs text-foreground shadow-2xl backdrop-blur-md">
            <div className="flex items-center justify-between gap-2 border-b border-border/70 px-3 py-2.5">
              <div className="flex items-center gap-2">
                <span
                  className={`size-2 rounded-full ${
                    connected ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'
                  }`}
                />
                <span className="font-bold text-foreground">{t('title')}</span>
                <span className="text-[11px] text-muted-foreground tabular-nums">
                  · {t('onlineCount', { count: displayOnline })}
                </span>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setSnowballMode((prev) => !prev)}
                  aria-pressed={snowballMode}
                  title={t('snowballButton')}
                  aria-label={t('snowballButton')}
                  className={`flex items-center rounded border px-1.5 py-0.5 text-[10px] transition-colors ${
                    snowballMode
                      ? 'border-sky-400/60 bg-sky-400/15 text-sky-300'
                      : 'border-border/70 text-muted-foreground hover:text-foreground'
                  }`}
                >
                  <Snowflake className="size-3" />
                </button>
                <button
                  type="button"
                  onClick={() => setGamesOpen((prev) => !prev)}
                  aria-pressed={gamesOpen}
                  className={`rounded border px-1.5 py-0.5 text-[10px] transition-colors ${
                    gamesOpen || duel?.phase === 'waiting' || tttGame?.phase === 'waiting'
                      ? 'border-primary/40 text-primary'
                      : 'border-border/70 text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {t('gamesButton')}
                </button>
                <button
                  type="button"
                  onClick={toggleCursors}
                  aria-pressed={showCursors}
                  className={`rounded border px-1.5 py-0.5 text-[10px] transition-colors ${
                    showCursors
                      ? 'border-primary/40 text-primary'
                      : 'border-border/70 text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {showCursors ? t('cursorsOn') : t('cursorsOff')}
                </button>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label={t('closeAria')}
                  className="rounded p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                >
                  <X className="size-3.5" />
                </button>
              </div>
            </div>

            {snowballMode && (
              <div className="border-b border-sky-400/30 bg-sky-400/10 px-3 py-1.5 text-[10px] text-sky-200">
                ❄️ {t('snowballActiveHint')}
              </div>
            )}

            {(gamesOpen || duel !== null || tttGame !== null) && (
              <div>
                <div className="flex items-center justify-between gap-2 border-b border-border/50 bg-background/50 px-3 py-1 text-[10px]">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setGameMode('rps')}
                      className={`rounded px-1.5 py-0.5 transition-colors ${
                        gameMode === 'rps'
                          ? 'bg-primary/20 font-medium text-primary'
                          : 'text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      {t('rps.button')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setGameMode('ttt')}
                      className={`rounded px-1.5 py-0.5 transition-colors ${
                        gameMode === 'ttt'
                          ? 'bg-primary/20 font-medium text-primary'
                          : 'text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      {t('ttt.button')}
                    </button>
                  </div>
                  {gameScore.wins + gameScore.losses + gameScore.draws > 0 && (
                    <span
                      data-testid="live-game-score"
                      className="tabular-nums text-[10px] text-muted-foreground"
                    >
                      {t('scoreBadge', gameScore)}
                    </span>
                  )}
                </div>
                {gameMode === 'rps' ? (
                  <RpsDuelBar
                    duel={duel}
                    selfId={clientIdRef.current}
                    connected={connected}
                    onChallengeAll={startOnlineChallenge}
                    onChallengeBot={startBotChallenge}
                    onAccept={acceptDuel}
                    onCancel={cancelDuel}
                    onPick={pickDuelMove}
                    onClose={() => {
                      setDuel(null);
                      setGamesOpen(false);
                    }}
                  />
                ) : (
                  <TicTacToeBar
                    game={tttGame}
                    selfId={clientIdRef.current}
                    connected={connected}
                    onChallengeAll={startOnlineTtt}
                    onChallengeBot={startBotTtt}
                    onAccept={acceptTtt}
                    onCancel={cancelTtt}
                    onMove={makeTttMove}
                    onClose={() => {
                      setTttGame(null);
                      setGamesOpen(false);
                    }}
                  />
                )}
              </div>
            )}

            <div className="border-b border-border/60 bg-background/40 px-3 py-2">
              {presence.users.length > 0 ? (
                <div className="flex flex-wrap items-center gap-1.5">
                  {presence.users.map((user) => (
                    <a
                      key={user.githubId}
                      href={`https://github.com/${user.login}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-full border border-border/80 bg-card/80 px-2 py-0.5 text-[11px] text-foreground/90 transition-colors hover:border-primary/50 hover:text-primary"
                    >
                      <img
                        src={user.avatarUrl}
                        alt={user.login}
                        className="size-3.5 rounded-full"
                      />
                      <span>@{user.login}</span>
                      <span className="text-[10px] text-muted-foreground">{user.page}</span>
                    </a>
                  ))}
                  {presence.guestsCount > 0 && (
                    <span className="text-[11px] text-muted-foreground">
                      {t('guestsSuffix', { count: presence.guestsCount })}
                    </span>
                  )}
                </div>
              ) : (
                <p className="text-[11px] text-muted-foreground">
                  {t('nobodySignedIn')}
                  {presence.guestsCount > 0
                    ? ` · ${t('guestsSuffix', { count: presence.guestsCount })}`
                    : ''}
                </p>
              )}
            </div>

            <div className="h-52 space-y-2.5 overflow-y-auto px-3 py-2.5">
              {messages.length === 0 ? (
                <p className="py-12 text-center text-[11px] text-muted-foreground">
                  {t('emptyChat')}
                </p>
              ) : (
                messages.map((msg) => (
                  <div key={msg.id} className="group flex items-start gap-2">
                    <img
                      src={msg.avatarUrl}
                      alt={msg.login}
                      className="mt-0.5 size-5 shrink-0 rounded-full"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 truncate">
                          <span className="font-semibold text-primary/95">@{msg.login}</span>
                          <span className="text-[10px] text-muted-foreground tabular-nums">
                            {formatTime(new Date(msg.createdAt))}
                          </span>
                        </div>
                        {isOwner && (
                          <button
                            type="button"
                            onClick={() => handleDelete(msg.id)}
                            aria-label={t('deleteAria')}
                            className="rounded p-0.5 text-muted-foreground opacity-60 transition-opacity hover:text-destructive group-hover:opacity-100"
                          >
                            <Trash2 className="size-3" />
                          </button>
                        )}
                      </div>
                      <p className="break-words text-foreground/90 leading-snug">{msg.message}</p>
                    </div>
                  </div>
                ))
              )}
              <div ref={feedEndRef} />
            </div>

            <div className="border-t border-border/70 p-2.5">
              {self ? (
                <form onSubmit={handleSubmit} className="space-y-1.5">
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      maxLength={280}
                      value={draft}
                      onChange={(event) => {
                        setDraft(event.target.value);
                        if (error) setError(null);
                      }}
                      placeholder={t('inputPlaceholder')}
                      aria-label={t('inputPlaceholder')}
                      className="min-w-0 flex-1 rounded border border-border bg-background/90 px-2.5 py-1.5 text-xs text-foreground placeholder:text-muted-foreground focus:border-primary/60 focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={!draft.trim() || !connected}
                      aria-label={t('sendAria')}
                      className="flex size-7 shrink-0 items-center justify-center rounded border border-primary/50 bg-primary/15 text-primary transition-colors hover:bg-primary/25 disabled:opacity-40"
                    >
                      <Send className="size-3.5" />
                    </button>
                  </div>
                  {error && <p className="text-[11px] text-destructive">{error}</p>}
                </form>
              ) : (
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="truncate text-muted-foreground">{t('signInPrompt')}</span>
                  <a
                    href={`/api/auth/github?next=${encodeURIComponent(pathname)}`}
                    className="shrink-0 rounded border border-primary/50 bg-primary/10 px-2 py-1 font-medium text-primary transition-colors hover:bg-primary/20"
                  >
                    {t('signInButton')}
                  </a>
                </div>
              )}
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          aria-expanded={open}
          aria-label={open ? t('closeAria') : t('openAria')}
          className="flex items-center gap-2 rounded-full border border-border bg-card/85 px-3 py-1.5 text-xs text-foreground shadow-lg backdrop-blur-sm transition-colors hover:border-primary/50 hover:text-primary"
        >
          <span
            className={`size-2 rounded-full ${
              connected ? 'bg-emerald-400 animate-pulse' : 'bg-muted-foreground/60'
            }`}
          />
          {presence.users.length > 0 && (
            <span className="flex -space-x-1.5">
              {presence.users.slice(0, 3).map((user) => (
                <img
                  key={user.githubId}
                  src={user.avatarUrl}
                  alt={user.login}
                  className="size-4 rounded-full ring-1 ring-card"
                />
              ))}
            </span>
          )}
          <span className="tabular-nums">{t('onlineCount', { count: displayOnline })}</span>
          <MessageSquare className="size-3.5 text-muted-foreground" aria-hidden="true" />
          {unreadCount > 0 && (
            <span className="rounded-full bg-primary px-1.5 py-0.2 text-[10px] font-bold text-primary-foreground tabular-nums">
              +{unreadCount}
            </span>
          )}
        </button>
      </div>
    </ModalPortal>
  );
}
