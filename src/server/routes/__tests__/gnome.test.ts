// @vitest-environment node
import { Elysia } from 'elysia';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createGnomeRoutes,
  parseGnomeLlmReply,
  resolveLlmConfig,
  resolveLlmConfigs,
} from '../gnome';

describe('gnome routes', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('auto-detects free LLM providers from API key prefix', () => {
    expect(resolveLlmConfig({ GNOME_LLM_API_KEY: 'gsk_demo' })).toMatchObject({
      apiUrl: 'https://api.groq.com/openai/v1/chat/completions',
      model: 'qwen/qwen3.8-27b',
    });
    expect(resolveLlmConfig({ GNOME_LLM_API_KEY: 'sk-or-v1-demo' })).toMatchObject({
      apiUrl: 'https://openrouter.ai/api/v1/chat/completions',
      model: 'openrouter/free',
    });
    expect(resolveLlmConfig({ GNOME_LLM_API_KEY: 'AIzaDemo' })).toMatchObject({
      apiUrl: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',
      model: 'gemini-2.5-flash',
    });
    expect(resolveLlmConfig({})).toBeNull();
    expect(
      resolveLlmConfigs({
        GNOME_LLM_API_KEY: 'gsk_demo',
        GNOME_LLM_FALLBACK_API_KEY: 'sk-or-v1-demo',
      })
    ).toHaveLength(2);
  });

  it('strips [dance] and [fireworks] tags from LLM output', () => {
    expect(parseGnomeLlmReply('погнали танцевать! [dance]')).toEqual({
      reply: 'погнали танцевать!',
      action: 'dance',
    });
    expect(parseGnomeLlmReply('бабах! [fireworks]')).toEqual({
      reply: 'бабах!',
      action: 'fireworks',
    });
    expect(parseGnomeLlmReply('метель! [snowstorm]')).toEqual({
      reply: 'метель!',
      action: 'snowstorm',
    });
  });

  it('returns local fallback mode when LLM is not configured', async () => {
    const app = new Elysia().use(
      createGnomeRoutes({
        getConfigs: () => [],
        now: () => Date.now(),
      })
    );

    const res = await app.handle(
      new Request('https://d3vo.ru/api/gnome/chat', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ message: 'привет', lang: 'ru' }),
      })
    );

    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({ mode: 'local', reply: null, action: null });
  });

  it('calls configured OpenAI-compatible endpoint and falls back to secondary provider on failure', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response('rate limited', { status: 429 }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            choices: [{ message: { content: 'подики зелёные, кофе тёплый! [dance]' } }],
          }),
          { headers: { 'content-type': 'application/json' } }
        )
      );
    vi.stubGlobal('fetch', fetchMock);

    const app = new Elysia().use(
      createGnomeRoutes({
        getConfigs: () => [
          {
            apiUrl: 'https://api.groq.com/openai/v1/chat/completions',
            apiKey: 'gsk_test',
            model: 'qwen/qwen3.8-27b',
          },
          {
            apiUrl: 'https://openrouter.ai/api/v1/chat/completions',
            apiKey: 'sk-or-test',
            model: 'openrouter/free',
          },
        ],
        now: () => Date.now(),
        getLiveStatus: async () => ({
          available: false,
          sites: [],
          nodes: [],
          windowDays: 30,
          checkedAt: new Date().toISOString(),
        }),
      })
    );

    const res = await app.handle(
      new Request('https://d3vo.ru/api/gnome/chat', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          message: 'станцуй!',
          lang: 'ru',
          page: '/status',
          history: [
            { speaker: 'visitor', text: '1' },
            { speaker: 'gnome', text: '2' },
            { speaker: 'visitor', text: '3' },
            { speaker: 'gnome', text: '4' },
          ],
        }),
      })
    );

    expect(fetchMock).toHaveBeenCalledTimes(2);
    const secondInit = fetchMock.mock.calls[1]?.[1] as { body?: string } | undefined;
    const secondPayload = JSON.parse(secondInit?.body ?? '{}') as {
      max_tokens?: number;
      reasoning?: { effort?: string };
      messages?: Array<{ role: string }>;
    };
    expect(secondPayload.max_tokens).toBe(140);
    expect(secondPayload.reasoning).toEqual({ effort: 'none' });
    // 1 system prompt + 2 capped history items + 1 current message
    expect(secondPayload.messages).toHaveLength(4);
    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({
      mode: 'llm',
      reply: 'подики зелёные, кофе тёплый!',
      action: 'dance',
    });
  });

  it('injects live k3s status and Last.fm track context only when asked', async () => {
    const fetchMock = vi.fn(
      async (_url: unknown, _init?: RequestInit) =>
        new Response(
          JSON.stringify({
            choices: [{ message: { content: 'все ноды живы, играет Crystal Castles!' } }],
          }),
          { headers: { 'content-type': 'application/json' } }
        )
    );
    vi.stubGlobal('fetch', fetchMock);

    const app = new Elysia().use(
      createGnomeRoutes({
        getConfigs: () => [
          {
            apiUrl: 'https://api.groq.com/openai/v1/chat/completions',
            apiKey: 'gsk_test',
            model: 'qwen/qwen3.8-27b',
          },
        ],
        now: () => Date.now(),
        getLiveStatus: async () => ({
          available: true,
          sites: [
            {
              name: 'd3vo.ru',
              url: 'https://d3vo.ru',
              up: true,
              latencyMs: 25,
              uptime: 1,
              statusCode: 200,
              certExpiryDays: 40,
              phases: null,
              stale: false,
              locationKey: 'frankfurt',
              hoster: 'Intezio',
            },
          ],
          nodes: [],
          windowDays: 30,
          checkedAt: new Date().toISOString(),
        }),
        getNowPlaying: async () => 'Crystal Castles — Suffocation',
      })
    );

    const res = await app.handle(
      new Request('https://d3vo.ru/api/gnome/chat', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          message: 'как серваки и какая музыка играет?',
          lang: 'ru',
          page: '/',
        }),
      })
    );

    expect(res.status).toBe(200);
    const reqInit = fetchMock.mock.calls[0]?.[1] as { body?: string } | undefined;
    const body = JSON.parse(reqInit?.body ?? '{}') as { messages?: Array<{ content: string }> };
    const systemContent = body.messages?.[0]?.content ?? '';
    expect(systemContent).toContain('sites 1/1 up');
    expect(systemContent).toContain('Crystal Castles — Suffocation');
  });

  it('omits empty site counts when prometheus returns nodes only', async () => {
    const fetchMock = vi.fn(
      async (_url: unknown, _init?: RequestInit) =>
        new Response(
          JSON.stringify({
            choices: [{ message: { content: 'одна нода отдыхает' } }],
          }),
          { headers: { 'content-type': 'application/json' } }
        )
    );
    vi.stubGlobal('fetch', fetchMock);

    const app = new Elysia().use(
      createGnomeRoutes({
        getConfigs: () => [
          {
            apiUrl: 'https://api.groq.com/openai/v1/chat/completions',
            apiKey: 'gsk_test',
            model: 'qwen/qwen3.8-27b',
          },
        ],
        now: () => Date.now(),
        getLiveStatus: async () => ({
          available: true,
          sites: [],
          nodes: [
            {
              name: 'node-01',
              url: null,
              up: true,
              latencyMs: 12,
              uptime: 1,
              statusCode: null,
              certExpiryDays: null,
              phases: null,
              stale: false,
              locationKey: 'frankfurt',
              hoster: 'Datagio',
            },
            {
              name: 'node-02',
              url: null,
              up: false,
              latencyMs: null,
              uptime: 0.9,
              statusCode: null,
              certExpiryDays: null,
              phases: null,
              stale: false,
              locationKey: 'warsaw',
              hoster: 'Intezio',
            },
          ],
          windowDays: 30,
          checkedAt: new Date().toISOString(),
        }),
      })
    );

    const res = await app.handle(
      new Request('https://d3vo.ru/api/gnome/chat', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          message: 'что с нодами?',
          lang: 'ru',
          page: '/',
        }),
      })
    );

    expect(res.status).toBe(200);
    const reqInit = fetchMock.mock.calls[0]?.[1] as { body?: string } | undefined;
    const body = JSON.parse(reqInit?.body ?? '{}') as { messages?: Array<{ content: string }> };
    const systemContent = body.messages?.[0]?.content ?? '';
    expect(systemContent).not.toContain('sites 0/0');
    expect(systemContent).toContain('nodes 1/2 up (down: node-02)');
  });
});
