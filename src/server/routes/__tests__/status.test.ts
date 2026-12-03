// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { statusRoutes } from '../status';

describe('status routes', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('maps edge site probes alongside cluster node probes and filters hidden admin hosts', async () => {
    const fetchMock = vi.fn(async (_url: unknown, init?: RequestInit) => {
      const body = String(init?.body ?? '');
      if (body.includes('probe_success%5B15m%5D')) {
        return new Response(
          JSON.stringify({
            status: 'success',
            data: {
              result: [
                { metric: { instance: 'https://d3vo.ru', probe_kind: 'edge' }, value: [1, '1'] },
                {
                  metric: { instance: 'https://grafana.kube.d3vo.ru', probe_kind: 'edge' },
                  value: [1, '1'],
                },
                {
                  metric: {
                    instance: '191.44.118.2',
                    probe_kind: 'node',
                    node: 'destorm-host.datagio.net',
                  },
                  value: [1, '1'],
                },
              ],
            },
          }),
          { headers: { 'content-type': 'application/json' } }
        );
      }

      return new Response(JSON.stringify({ status: 'success', data: { result: [] } }), {
        headers: { 'content-type': 'application/json' },
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    const res = await statusRoutes.handle(new Request('https://d3vo.ru/api/status'));
    expect(res.status).toBe(200);
    const json = (await res.json()) as {
      available: boolean;
      sites: Array<{ name: string; up: boolean }>;
      nodes: Array<{ name: string; up: boolean; hoster: string | null }>;
    };

    expect(json.available).toBe(true);
    expect(json.sites).toHaveLength(1);
    expect(json.sites[0]).toMatchObject({ name: 'd3vo.ru', up: true });
    expect(json.nodes).toHaveLength(1);
    expect(json.nodes[0]).toMatchObject({ name: 'node-01', up: true, hoster: 'Datagio' });
  });
});
