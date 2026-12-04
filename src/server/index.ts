import { randomUUID } from 'node:crypto';
import { Elysia } from 'elysia';
import {
  deleteExpiredSessions,
  ensureSchema,
  pingDatabase,
  pruneExpiredLivePresence,
  sql,
} from './db';
import { clientIp } from './lib/client-ip';
import { logError, logInfo, logWarn } from './lib/logger';
import { startMusicBackgroundScheduler, stopMusicBackgroundScheduler } from './music/sync';
import { authRoutes } from './routes/auth';
import { gnomeRoutes } from './routes/gnome';
import { guestbookRoutes } from './routes/guestbook';
import { liveRoutes, startLiveEventListener, stopLiveEventListener } from './routes/live';
import { musicRoutes } from './routes/music';
import { postsRoutes } from './routes/posts';
import { statusRoutes } from './routes/status';
import { vitalsRoutes } from './routes/vitals';
import { wakatimeRoutes } from './routes/wakatime';
import { wishlistRoutes } from './routes/wishlist';

const PORT = 3000;
const SESSION_CLEANUP_INTERVAL = 60 * 60 * 1000;

try {
  await ensureSchema();
  logInfo('db-ready');
  await startLiveEventListener();
  startMusicBackgroundScheduler();
} catch (err) {
  logError('db-init-failed', err);
}

const cleanupTimer = setInterval(() => {
  deleteExpiredSessions().catch((err) => logError('session-cleanup-failed', err));
  pruneExpiredLivePresence().catch((err) => logError('presence-cleanup-failed', err));
}, SESSION_CLEANUP_INTERVAL);
cleanupTimer.unref();

const requestTiming = new WeakMap<Request, { id: string; startedAt: number }>();

const app = new Elysia()
  .onRequest(({ request }) => {
    requestTiming.set(request, {
      id: randomUUID(),
      startedAt: performance.now(),
    });
  })
  .onAfterResponse(({ request, set }) => {
    const url = new URL(request.url);
    const status = typeof set.status === 'number' ? set.status : 200;
    if (url.pathname === '/api/health' && status < 400) return;
    if (
      url.pathname === '/api/live' &&
      request.headers.get('upgrade')?.toLowerCase() === 'websocket'
    ) {
      return;
    }

    const timing = requestTiming.get(request);
    const durationMs = timing ? Math.round((performance.now() - timing.startedAt) * 10) / 10 : null;
    const fields = {
      requestId: timing?.id,
      method: request.method,
      path: url.pathname,
      status,
      durationMs,
      ip: clientIp(Object.fromEntries(request.headers.entries())),
    };

    if (status >= 500) {
      logError('http-request', new Error(`HTTP ${status}`), fields);
    } else if (status >= 400) {
      logWarn('http-request', fields);
    } else {
      logInfo('http-request', fields);
    }
  })
  // elysia applies lifecycle hooks only to routes registered after them
  .onError(({ code, error, set }) => {
    if (code === 'NOT_FOUND') {
      set.status = 404;
      return { error: 'Not found' };
    }
    logError('http-unhandled-error', error, { code });
    set.status = 500;
    return { error: 'Internal error' };
  })
  .get('/api/health', async ({ set }) => {
    try {
      await pingDatabase();
      return { ok: true, db: 'up' };
    } catch (err) {
      logError('healthcheck-failed', err);
      set.status = 503;
      return { ok: false, db: 'down' };
    }
  })
  .use(wakatimeRoutes)
  .use(vitalsRoutes)
  .use(authRoutes)
  .use(gnomeRoutes)
  .use(guestbookRoutes)
  .use(liveRoutes)
  .use(musicRoutes)
  .use(postsRoutes)
  .use(statusRoutes)
  .use(wishlistRoutes)
  .listen({ port: PORT, hostname: '0.0.0.0' });

logInfo('server-started', { port: PORT });

let shuttingDown = false;
async function shutdown(signal: string): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;
  logInfo('server-stopping', { signal });
  clearInterval(cleanupTimer);
  stopMusicBackgroundScheduler();
  await stopLiveEventListener();
  try {
    await app.stop();
  } catch {
    // ignore stop errors when server was not listening
  }
  await sql.end({ timeout: 5 }).catch(() => {});
  process.exit(0);
}

for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.on(signal, () => {
    void shutdown(signal);
  });
}

export type App = typeof app;
