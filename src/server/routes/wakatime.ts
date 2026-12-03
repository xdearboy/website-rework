import { Elysia } from 'elysia';
import { logError } from '../lib/logger';

const WAKATIME_STATS_URL =
  'https://wakatime.com/api/v1/users/c3f485f7-8582-479b-8553-346efec978b5/stats/last_year?timeout=15';
const WAKATIME_TOP_LANGUAGES = 8;
const WAKATIME_CACHE_TTL = 60 * 60 * 1000;
const WAKATIME_FETCH_TIMEOUT_MS = 5000;

interface WakatimeLanguage {
  name: string;
  percent: number;
}

interface WakatimeStats {
  human_readable_total: string;
  human_readable_range: string;
  languages: WakatimeLanguage[];
}

interface WakatimeApiResponse {
  data?: {
    human_readable_total?: unknown;
    human_readable_range?: unknown;
    languages?: Array<{ name?: unknown; percent?: unknown }>;
  };
}

let cachedStats: { timestamp: number; data: WakatimeStats } | null = null;
let inFlightStats: Promise<WakatimeStats> | null = null;

async function requestWakatimeStats(): Promise<WakatimeStats> {
  const response = await fetch(WAKATIME_STATS_URL, {
    signal: AbortSignal.timeout(WAKATIME_FETCH_TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new Error(`WakaTime request failed: ${response.status}`);
  }

  const json = (await response.json()) as WakatimeApiResponse;
  const payload = json.data ?? {};
  const languages: WakatimeLanguage[] = Array.isArray(payload.languages)
    ? payload.languages
        .filter(
          (lang): lang is { name: string; percent: number } =>
            typeof lang.name === 'string' &&
            typeof lang.percent === 'number' &&
            Number.isFinite(lang.percent)
        )
        .slice(0, WAKATIME_TOP_LANGUAGES)
    : [];

  const result: WakatimeStats = {
    human_readable_total:
      typeof payload.human_readable_total === 'string' ? payload.human_readable_total : '',
    human_readable_range:
      typeof payload.human_readable_range === 'string' ? payload.human_readable_range : '',
    languages,
  };

  cachedStats = { timestamp: Date.now(), data: result };
  return result;
}

async function fetchWakatimeStats(): Promise<WakatimeStats> {
  if (cachedStats && Date.now() - cachedStats.timestamp < WAKATIME_CACHE_TTL) {
    return cachedStats.data;
  }

  if (!inFlightStats) {
    inFlightStats = requestWakatimeStats().finally(() => {
      inFlightStats = null;
    });
  }

  return inFlightStats;
}

export const wakatimeRoutes = new Elysia().get('/api/wakatime', async ({ set }) => {
  try {
    set.headers['Cache-Control'] = 'public, max-age=3600';
    return await fetchWakatimeStats();
  } catch (err) {
    logError('wakatime-fetch-failed', err);
    if (cachedStats) {
      return cachedStats.data;
    }
    set.status = 502;
    return { human_readable_total: '', human_readable_range: '', languages: [] };
  }
});
