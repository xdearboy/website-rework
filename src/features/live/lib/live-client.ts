import type { SessionUser } from '@/shared/lib/auth-client';

export interface LiveOnlineUser {
  githubId: number;
  login: string;
  avatarUrl: string;
  page: string;
}

export interface LivePresenceSnapshot {
  totalOnline: number;
  guestsCount: number;
  users: LiveOnlineUser[];
}

export interface LiveChatMessage {
  id: number;
  githubId: number;
  login: string;
  avatarUrl: string;
  message: string;
  createdAt: string;
}

export interface LiveCursor {
  cursorId: string;
  label: string;
  avatarUrl: string | null;
  page: string;
  dx: number;
  ny: number;
}

export interface LiveClick extends LiveCursor {
  clickId: string;
}

export interface LiveSnowball extends LiveCursor {
  ballId: string;
}

export type LiveTttAction = 'challenge' | 'accept' | 'move' | 'cancel';

export interface LiveTttEvent {
  gameId: string;
  action: LiveTttAction;
  senderId: string;
  senderLabel: string;
  index?: number;
}

export type LiveDuelAction = 'challenge' | 'accept' | 'commit' | 'reveal' | 'cancel';

export interface LiveDuelEvent {
  duelId: string;
  action: LiveDuelAction;
  senderId: string;
  senderLabel: string;
  targetId?: string;
  commit?: string;
  choice?: 'rock' | 'paper' | 'scissors';
  nonce?: string;
}

export type LiveServerEvent =
  | {
      type: 'init';
      self: SessionUser | null;
      selfClientId: string;
      isOwner: boolean;
      presence: LivePresenceSnapshot;
      messages: LiveChatMessage[];
    }
  | { type: 'presence'; presence: LivePresenceSnapshot }
  | { type: 'message'; message: LiveChatMessage }
  | { type: 'delete'; id: number }
  | { type: 'cursor'; cursor: LiveCursor }
  | { type: 'click'; click: LiveClick }
  | { type: 'snowball'; snowball: LiveSnowball }
  | { type: 'duel'; duel: LiveDuelEvent }
  | { type: 'ttt'; ttt: LiveTttEvent }
  | { type: 'error'; code: string; message: string; retryAfter?: number };

const CLIENT_ID_STORAGE_KEY = 'live-client-id';

export function getOrCreateLiveClientId(): string {
  if (typeof window === 'undefined') return 'server-client';

  try {
    const existing = window.sessionStorage.getItem(CLIENT_ID_STORAGE_KEY);
    if (existing && /^[a-zA-Z0-9_-]{8,64}$/.test(existing)) {
      return existing;
    }
    const created =
      typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `visitor-${Math.random().toString(36).slice(2, 12)}`;
    window.sessionStorage.setItem(CLIENT_ID_STORAGE_KEY, created);
    return created;
  } catch {
    return `visitor-${Math.random().toString(36).slice(2, 12)}`;
  }
}

export function buildLiveWebSocketUrl(page: string, clientId: string): string {
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const params = new URLSearchParams({ page, clientId });
  return `${protocol}//${window.location.host}/api/live?${params.toString()}`;
}

export async function fetchLiveState(): Promise<{
  presence: LivePresenceSnapshot;
  messages: LiveChatMessage[];
}> {
  const res = await fetch('/api/live/state');
  if (!res.ok) throw new Error(`Failed to fetch live state: ${res.status}`);
  return (await res.json()) as {
    presence: LivePresenceSnapshot;
    messages: LiveChatMessage[];
  };
}
