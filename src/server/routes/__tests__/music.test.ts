// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { createMusicRoutes } from '../music';

describe('music routes', () => {
  it('returns cached snapshot and owner flag from GET /api/music', async () => {
    const routes = createMusicRoutes({
      getSnapshot: async () => ({
        libraryRevision: 42,
        analysis: null,
        sync: { state: 'idle', stage: null, revision: 42, syncedAt: null, error: null },
      }),
      triggerSync: async () => true,
      getCurrentUser: async () => ({
        githubId: 105206420,
        login: 'xdearboy',
        avatarUrl: 'https://example.com/a.png',
      }),
      checkOwner: () => true,
      hasToken: () => true,
    });

    const res = await routes.handle(new Request('https://d3vo.ru/api/music'));
    expect(res.status).toBe(200);
    const json = (await res.json()) as {
      available: boolean;
      isOwner: boolean;
      sync: { revision: number | null; stage: string | null; error: string | null };
    };
    expect(json.available).toBe(false);
    expect(json.isOwner).toBe(true);
    expect(json.sync.revision).toBe(42);
  });

  it('sanitizes internal sync details for non-owner visitors', async () => {
    const routes = createMusicRoutes({
      getSnapshot: async () => ({
        libraryRevision: 42,
        analysis: null,
        sync: {
          state: 'error',
          stage: 'ym_credits (123)',
          revision: 42,
          syncedAt: null,
          error: 'internal upstream detail',
        },
      }),
      triggerSync: async () => true,
      getCurrentUser: async () => null,
      checkOwner: () => false,
      hasToken: () => true,
    });

    const res = await routes.handle(new Request('https://d3vo.ru/api/music'));
    expect(res.status).toBe(200);
    const json = (await res.json()) as {
      isOwner: boolean;
      sync: { revision: number | null; stage: string | null; error: string | null };
    };
    expect(json.isOwner).toBe(false);
    expect(json.sync.revision).toBeNull();
    expect(json.sync.stage).toBeNull();
    expect(json.sync.error).toBe('sync failed');
  });

  it('rejects non-owner POST /api/music/sync and triggers sync for owner', async () => {
    const triggerSync = vi.fn(async () => true);

    const guestRoutes = createMusicRoutes({
      getSnapshot: async () => ({
        libraryRevision: null,
        analysis: null,
        sync: { state: 'idle', stage: null, revision: null, syncedAt: null, error: null },
      }),
      triggerSync,
      getCurrentUser: async () => null,
      checkOwner: () => false,
      hasToken: () => true,
    });
    const guestRes = await guestRoutes.handle(
      new Request('https://d3vo.ru/api/music/sync', { method: 'POST' })
    );
    expect(guestRes.status).toBe(401);

    const nonOwnerRoutes = createMusicRoutes({
      getSnapshot: async () => ({
        libraryRevision: null,
        analysis: null,
        sync: { state: 'idle', stage: null, revision: null, syncedAt: null, error: null },
      }),
      triggerSync,
      getCurrentUser: async () => ({ githubId: 123, login: 'other', avatarUrl: 'x' }),
      checkOwner: () => false,
      hasToken: () => true,
    });
    const nonOwnerRes = await nonOwnerRoutes.handle(
      new Request('https://d3vo.ru/api/music/sync', { method: 'POST' })
    );
    expect(nonOwnerRes.status).toBe(403);

    const ownerRoutes = createMusicRoutes({
      getSnapshot: async () => ({
        libraryRevision: null,
        analysis: null,
        sync: { state: 'idle', stage: null, revision: null, syncedAt: null, error: null },
      }),
      triggerSync,
      getCurrentUser: async () => ({ githubId: 105206420, login: 'xdearboy', avatarUrl: 'x' }),
      checkOwner: () => true,
      hasToken: () => true,
    });
    const ownerRes = await ownerRoutes.handle(
      new Request('https://d3vo.ru/api/music/sync?force=true', { method: 'POST' })
    );
    expect(ownerRes.status).toBe(202);
    expect(triggerSync).toHaveBeenCalledWith({ force: true });
  });
});
