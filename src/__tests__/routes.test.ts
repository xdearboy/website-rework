import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { PAGE_META_ENTRIES } from '../../plugins/lib/page-meta-data';

function extractStaticRoutesFromApp(): string[] {
  const source = fs.readFileSync(path.resolve('src/App.tsx'), 'utf8');
  const matches = Array.from(source.matchAll(/<Route\s+path="([^"]+)"/g)).map((m) => m[1]);
  return matches.filter((route) => route !== '/' && route !== '*' && !route.includes(':'));
}

describe('Route consistency across App, pageMetaPlugin, explorePages, and nginx', () => {
  it('registers every static SPA page route in pageMetaPlugin', () => {
    const appRoutes = extractStaticRoutesFromApp();
    const metaRoutes = new Set(PAGE_META_ENTRIES.map((entry) => `/${entry.route}`));

    for (const route of appRoutes) {
      expect(metaRoutes.has(route)).toBe(true);
    }
  });

  it('allows every static SPA page route in nginx.conf fallback map', () => {
    const appRoutes = extractStaticRoutesFromApp();
    const nginxSource = fs.readFileSync(path.resolve('nginx.conf'), 'utf8');

    for (const route of appRoutes) {
      expect(nginxSource).toContain(`${route} 1;`);
    }
  });

  it('links every explorePage from HomePage data to an existing App route', () => {
    const appRoutes = new Set(extractStaticRoutesFromApp());
    const homeDataSource = fs.readFileSync(path.resolve('src/features/home/data.ts'), 'utf8');
    const exploreMatches = Array.from(homeDataSource.matchAll(/to:\s*'([^']+)'/g)).map((m) => m[1]);

    expect(exploreMatches.length).toBeGreaterThan(0);
    for (const target of exploreMatches) {
      expect(appRoutes.has(target)).toBe(true);
    }
  });
});
