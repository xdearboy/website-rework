import { Elysia } from 'elysia';
import type { SessionUser } from '../db';
import { SESSION_COOKIE, currentUser, isOwner } from '../lib/auth';
import { logError } from '../lib/logger';
import { getCachedMusicSnapshot, runMusicSync } from '../music/sync';

export interface MusicRouteDeps {
  getSnapshot: typeof getCachedMusicSnapshot;
  triggerSync: (options?: { force?: boolean }) => Promise<boolean>;
  getCurrentUser: (token: string | undefined) => Promise<SessionUser | null>;
  checkOwner: (user: SessionUser | null) => boolean;
  hasToken: () => boolean;
}

const defaultDeps: MusicRouteDeps = {
  getSnapshot: getCachedMusicSnapshot,
  triggerSync: runMusicSync,
  getCurrentUser: currentUser,
  checkOwner: isOwner,
  hasToken: () => Boolean(process.env.YANDEX_MUSIC_TOKEN?.trim()),
};

export function createMusicRoutes(deps: MusicRouteDeps = defaultDeps) {
  return new Elysia()
    .get('/api/music', async ({ cookie, set }) => {
      try {
        const [snapshot, user] = await Promise.all([
          deps.getSnapshot(),
          deps.getCurrentUser(cookie[SESSION_COOKIE]?.value as string | undefined),
        ]);

        const owner = deps.checkOwner(user);
        set.headers['Cache-Control'] =
          snapshot.sync.state === 'syncing' || owner ? 'no-store' : 'public, max-age=60';

        const publicSync = owner
          ? snapshot.sync
          : {
              state: snapshot.sync.state,
              stage: null,
              revision: null,
              syncedAt: snapshot.sync.syncedAt,
              error: snapshot.sync.state === 'error' ? 'sync failed' : null,
            };

        return {
          available: snapshot.analysis !== null,
          analysis: snapshot.analysis,
          sync: publicSync,
          isOwner: owner,
        };
      } catch (err) {
        logError('music-snapshot-read-failed', err);
        set.status = 500;
        return {
          available: false,
          analysis: null,
          sync: { state: 'error', stage: null, revision: null, syncedAt: null, error: 'DB error' },
          isOwner: false,
        };
      }
    })
    .post('/api/music/sync', async ({ cookie, query, set }) => {
      const user = await deps.getCurrentUser(cookie[SESSION_COOKIE]?.value as string | undefined);
      if (!user) {
        set.status = 401;
        return { error: 'sign in with github required' };
      }
      if (!deps.checkOwner(user)) {
        set.status = 403;
        return { error: 'owner only' };
      }
      if (!deps.hasToken()) {
        set.status = 503;
        return { error: 'YANDEX_MUSIC_TOKEN is not configured' };
      }

      const force = query.force === '1' || query.force === 'true';
      void deps.triggerSync({ force });
      set.status = 202;
      return { ok: true, started: true };
    });
}

export const musicRoutes = createMusicRoutes();
