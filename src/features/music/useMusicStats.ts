import { useCallback, useEffect, useState } from 'react';
import type { MusicApiResponse } from './types';

const POLL_SYNCING_MS = 3_000;

export function useMusicStats() {
  const [data, setData] = useState<MusicApiResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncingRequest, setSyncingRequest] = useState(false);

  const load = useCallback(async (signal?: AbortSignal) => {
    try {
      const response = await fetch('/api/music', { signal });
      if (!response.ok) return null;
      const json = (await response.json()) as MusicApiResponse;
      setData(json);
      return json;
    } catch {
      return null;
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  const isSyncing = data?.sync.state === 'syncing';

  useEffect(() => {
    if (!isSyncing) return;
    const controller = new AbortController();
    const timer = setInterval(() => {
      void load(controller.signal);
    }, POLL_SYNCING_MS);

    return () => {
      controller.abort();
      clearInterval(timer);
    };
  }, [isSyncing, load]);

  const triggerSync = useCallback(
    async (force = false) => {
      if (syncingRequest) return;
      setSyncingRequest(true);
      try {
        const query = force ? '?force=true' : '';
        const response = await fetch(`/api/music/sync${query}`, { method: 'POST' });
        if (response.ok) {
          await load();
        }
      } finally {
        setSyncingRequest(false);
      }
    },
    [load, syncingRequest]
  );

  return { data, loading, syncingRequest, triggerSync };
}
