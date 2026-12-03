import { Elysia, t } from 'elysia';
import { wishlistItems } from '../../features/wishlist/data';
import {
  OWNER_BIRTHDAY,
  getBirthdayCountdown,
  getNewYearCountdown,
} from '../../shared/lib/winterCountdown';
import { clientIp } from '../lib/client-ip';
import { logWarn } from '../lib/logger';

const LLM_TIMEOUT_MS = 8000;
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 10;

export type GnomeAction = 'dance' | 'fireworks' | 'snowstorm';

export interface GnomeLlmConfig {
  apiUrl: string;
  apiKey?: string;
  model: string;
}

export interface GnomeRouteDeps {
  getConfigs: () => GnomeLlmConfig[];
  now: () => number;
}

function resolveProviderEntry(
  apiKeyRaw: string | undefined,
  apiUrlRaw: string | undefined,
  modelRaw: string | undefined
): GnomeLlmConfig | null {
  const apiKey = apiKeyRaw?.trim() || undefined;
  let apiUrl = apiUrlRaw?.trim() || undefined;
  let model = modelRaw?.trim() || undefined;

  if (!apiUrl && apiKey) {
    if (apiKey.startsWith('gsk_')) {
      apiUrl = 'https://api.groq.com/openai/v1/chat/completions';
      model ||= 'qwen/qwen3.8-27b';
    } else if (apiKey.startsWith('sk-or-')) {
      apiUrl = 'https://openrouter.ai/api/v1/chat/completions';
      model ||= 'openrouter/free';
    } else if (apiKey.startsWith('AIza')) {
      apiUrl = 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions';
      model ||= 'gemini-2.5-flash';
    }
  }

  if (!apiUrl || !model) return null;
  return { apiUrl, apiKey, model };
}

export function resolveLlmConfig(
  env: Record<string, string | undefined> = process.env
): GnomeLlmConfig | null {
  return resolveProviderEntry(env.GNOME_LLM_API_KEY, env.GNOME_LLM_API_URL, env.GNOME_LLM_MODEL);
}

export function resolveLlmConfigs(
  env: Record<string, string | undefined> = process.env
): GnomeLlmConfig[] {
  const primary = resolveProviderEntry(
    env.GNOME_LLM_API_KEY,
    env.GNOME_LLM_API_URL,
    env.GNOME_LLM_MODEL
  );
  const fallback = resolveProviderEntry(
    env.GNOME_LLM_FALLBACK_API_KEY,
    env.GNOME_LLM_FALLBACK_API_URL,
    env.GNOME_LLM_FALLBACK_MODEL
  );
  return [primary, fallback].filter((entry): entry is GnomeLlmConfig => entry !== null);
}

export function parseGnomeLlmReply(rawContent: string): {
  reply: string;
  action: GnomeAction | null;
} {
  let action: GnomeAction | null = null;
  if (/\[snowstorm\]/i.test(rawContent)) {
    action = 'snowstorm';
  } else if (/\[fireworks\]/i.test(rawContent)) {
    action = 'fireworks';
  } else if (/\[dance\]/i.test(rawContent)) {
    action = 'dance';
  }

  const reply = rawContent
    .replace(/\[(dance|fireworks|snowstorm)\]/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();

  return { reply, action };
}

const WISHLIST_TOP_SUMMARY = wishlistItems
  .filter((item) => item.tier === 'S+' || item.tier === 'S')
  .slice(0, 5)
  .map((item) => `${item.title.ru}${item.price ? ` (${item.price})` : ''}`)
  .join(', ');

const WISHLIST_BUDGET_SUMMARY = wishlistItems
  .filter((item) => item.tier === 'D' || item.tier === 'F')
  .map((item) => `${item.title.ru}${item.price ? ` (${item.price})` : ''}`)
  .join(', ');

function buildPageContext(page: string): string {
  if (page.startsWith('/wishlist')) {
    return `Current page /wishlist tiers: top (S+/S): ${WISHLIST_TOP_SUMMARY}; budget/meme (D/F, 100-1500₽): ${WISHLIST_BUDGET_SUMMARY}; free option: warm note in /guestbook or /donate.`;
  }
  if (page.startsWith('/blog')) {
    return 'Current page /blog posts: "prom++ vs Prometheus" (tested 500k series: 4.4x memory saving vs Flant 7.8x claim), "max messenger breakdown", "2025 Year in Review", "Top 5 things", "Coffee recipe" (7% strawberry syrup, 2 tsp cocoa, chocolate).';
  }
  if (page.startsWith('/uses')) {
    return 'Current page /uses stack: Desktop RTX 5060 Ti / Ryzen 5 5600 / 16GB RAM (Win11), MacBook Air 13 M5 (macOS Tahoe 26), Debian servers; Neovim/VS Code/Alacritty/tmux/zsh; k3s, Proxmox, Docker, Ansible, OpenTofu, Firefox.';
  }
  if (page.startsWith('/status')) {
    return 'Current page /status: live blackbox & cluster uptime monitoring for d3vo.ru k3s services.';
  }
  if (page.startsWith('/gallery')) {
    return 'Current page /gallery: street & travel photography by @xdearboy (shot on Nikon D3300 18-55mm).';
  }
  if (page.startsWith('/guestbook')) {
    return 'Current page /guestbook: GitHub OAuth guestbook where visitors leave notes and @xdearboy replies.';
  }
  if (page.startsWith('/donate')) {
    return 'Current page /donate: ways to financially support @xdearboy, his homelab and side projects.';
  }
  if (page.startsWith('/wpw')) {
    return 'Current page /wpw: personal note & explainer about Wolff-Parkinson-White (WPW) heart syndrome.';
  }
  return 'Current page / (home): @xdearboy — mid-level DevOps & fullstack engineer (Python/JS/TS/Rust, k8s, Linux, photography); shows GitHub repos, commit heatmap, WakaTime stats, 88x31 badge.';
}

function buildSystemPrompt(lang: 'ru' | 'en', page: string, currentTime: Date): string {
  const newYear = getNewYearCountdown(currentTime);
  const birthday = OWNER_BIRTHDAY ? getBirthdayCountdown(OWNER_BIRTHDAY, currentTime) : null;

  return [
    'You are Cluster (Кластер), a friendly tiny winter pixel gnome & mascot of d3vo.ru (k3s site of @xdearboy).',
    'You climb UI blocks with your pixel ladder, sit on cards, sip cocoa, watch pods, and love dancing.',
    `Reply in grammatically clean ${lang === 'en' ? 'English' : 'Russian'}: cozy, witty, helpful, 1-2 short sentences (<240 chars, plain text, no markdown).`,
    buildPageContext(page),
    'Other routes: /, /blog, /wishlist, /gallery, /guestbook, /status, /uses, /donate, /wpw.',
    `Calendar (mention ONLY if asked): ${newYear.parts.days}d until New Year${birthday ? `, ${birthday.days}d until @xdearboy bday Dec 29` : ''}. Never invent facts.`,
    'Action tags: append [dance] ONLY if asked to dance; [fireworks] ONLY if asked for fireworks/confetti; [snowstorm] ONLY if asked for a snowstorm/blizzard.',
  ].join(' ');
}

interface ChatCompletionMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

async function requestGnomeCompletion(
  config: GnomeLlmConfig,
  messages: ChatCompletionMessage[]
): Promise<{ reply: string; action: GnomeAction | null } | null> {
  const requestHeaders: Record<string, string> = {
    'Content-Type': 'application/json',
    'HTTP-Referer': 'https://d3vo.ru',
    'X-Title': 'd3vo.ru',
  };
  if (config.apiKey) {
    requestHeaders.Authorization = `Bearer ${config.apiKey}`;
  }

  const payload: Record<string, unknown> = {
    model: config.model,
    max_tokens: 140,
    temperature: 0.45,
    messages,
  };
  if (config.apiUrl.includes('openrouter.ai')) {
    payload.reasoning = { effort: 'none' };
  }

  try {
    const res = await fetch(config.apiUrl, {
      method: 'POST',
      headers: requestHeaders,
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(LLM_TIMEOUT_MS),
    });

    if (!res.ok) {
      logWarn('gnome-llm-upstream-error', { model: config.model, status: res.status });
      return null;
    }

    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: unknown } }>;
    };
    const content = data.choices?.[0]?.message?.content;
    if (typeof content !== 'string' || !content.trim()) {
      return null;
    }

    const parsed = parseGnomeLlmReply(content);
    return parsed.reply ? parsed : null;
  } catch (err) {
    logWarn('gnome-llm-request-failed', { model: config.model, error: String(err) });
    return null;
  }
}

export function createGnomeRoutes(deps: GnomeRouteDeps) {
  const requestLogByIp = new Map<string, number[]>();

  const isRateLimited = (ip: string, timestamp: number): boolean => {
    const cutoff = timestamp - RATE_LIMIT_WINDOW_MS;
    const recent = (requestLogByIp.get(ip) ?? []).filter((ts) => ts > cutoff);
    if (recent.length >= RATE_LIMIT_MAX_REQUESTS) {
      requestLogByIp.set(ip, recent);
      return true;
    }
    recent.push(timestamp);
    requestLogByIp.set(ip, recent);

    if (requestLogByIp.size > 500) {
      for (const [key, timestamps] of requestLogByIp.entries()) {
        if (timestamps.every((ts) => ts <= cutoff)) {
          requestLogByIp.delete(key);
        }
      }
    }
    return false;
  };

  return new Elysia().post(
    '/api/gnome/chat',
    async ({ body, headers }) => {
      const configs = deps.getConfigs();
      if (configs.length === 0) {
        return { mode: 'local' as const, reply: null, action: null };
      }

      const ip = clientIp(headers);
      const nowMs = deps.now();
      if (isRateLimited(ip, nowMs)) {
        return { mode: 'local' as const, reply: null, action: null };
      }

      const message = body.message.trim();
      if (!message) {
        return { mode: 'local' as const, reply: null, action: null };
      }

      const lang = body.lang === 'en' ? 'en' : 'ru';
      const page = typeof body.page === 'string' && body.page.startsWith('/') ? body.page : '/';
      const recentHistory: ChatCompletionMessage[] = (body.history ?? [])
        .slice(-2)
        .map((entry) => ({
          role: entry.speaker === 'visitor' ? ('user' as const) : ('assistant' as const),
          content: entry.text.slice(0, 140),
        }));

      const messages: ChatCompletionMessage[] = [
        { role: 'system', content: buildSystemPrompt(lang, page, new Date(nowMs)) },
        ...recentHistory,
        { role: 'user', content: message },
      ];

      for (const config of configs) {
        const parsed = await requestGnomeCompletion(config, messages);
        if (parsed) {
          return { mode: 'llm' as const, reply: parsed.reply, action: parsed.action };
        }
      }

      return { mode: 'local' as const, reply: null, action: null };
    },
    {
      body: t.Object({
        message: t.String({ minLength: 1, maxLength: 200 }),
        lang: t.Optional(t.Union([t.Literal('ru'), t.Literal('en')])),
        page: t.Optional(t.String({ maxLength: 64 })),
        history: t.Optional(
          t.Array(
            t.Object({
              speaker: t.Union([t.Literal('gnome'), t.Literal('visitor')]),
              text: t.String({ maxLength: 300 }),
            }),
            { maxItems: 6 }
          )
        ),
      }),
    }
  );
}

export const gnomeRoutes = createGnomeRoutes({
  getConfigs: () => resolveLlmConfigs(),
  now: () => Date.now(),
});
