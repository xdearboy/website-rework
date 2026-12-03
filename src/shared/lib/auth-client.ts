export interface SessionUser {
  githubId: number;
  login: string;
  avatarUrl: string;
}

export interface Session {
  user: SessionUser | null;
  isOwner: boolean;
  ownerGithubId: number;
}

export async function fetchSession(): Promise<Session> {
  const res = await fetch('/api/auth/me');
  if (!res.ok) throw new Error(`Failed to fetch session: ${res.status}`);
  return (await res.json()) as Session;
}

export async function logout(): Promise<void> {
  const res = await fetch('/api/auth/logout', { method: 'POST' });
  if (!res.ok) throw new Error(`Failed to log out: ${res.status}`);
}
