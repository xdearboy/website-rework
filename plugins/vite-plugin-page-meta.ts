import fs from 'node:fs';
import path from 'node:path';
import type { Plugin } from 'vite';
import { applyMeta, resolveOgImageUrl } from './lib/html-meta';
import { PAGE_META_ENTRIES, SITE_URL } from './lib/page-meta-data';

const PRIORITY: Record<string, string> = {
  blog: '0.8',
  blog_post: '0.7',
  gallery: '0.6',
  wishlist: '0.6',
  status: '0.6',
  wpw: '0.6',
  donate: '0.5',
  guestbook: '0.5',
  uses: '0.4',
  changelog: '0.4',
};

function urlEntry(loc: string, changefreq: string, priority: string): string {
  return `  <url>
    <loc>${loc}</loc>
    <changefreq>${changefreq}</changefreq>
    <priority>${priority}</priority>
  </url>`;
}

function buildSitemap(slugs: string[]): string {
  const entries = [
    urlEntry(`${SITE_URL}/`, 'weekly', '1.0'),
    ...PAGE_META_ENTRIES.map((page) =>
      urlEntry(
        `${SITE_URL}/${page.route}`,
        page.route === 'blog' || page.route === 'guestbook' || page.route === 'changelog'
          ? 'weekly'
          : 'monthly',
        PRIORITY[page.route] ?? '0.5'
      )
    ),
    ...slugs.map((slug) => urlEntry(`${SITE_URL}/blog/${slug}`, 'monthly', PRIORITY.blog_post)),
  ];

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries.join('\n')}
</urlset>
`;
}

export function pageMetaPlugin(): Plugin {
  let outDir = 'dist';

  return {
    name: 'page-meta',
    configResolved(config) {
      outDir = config.build.outDir || 'dist';
    },
    writeBundle() {
      const indexPath = path.join(outDir, 'index.html');
      if (!fs.existsSync(indexPath)) return;

      const indexHtml = fs.readFileSync(indexPath, 'utf8');

      for (const page of PAGE_META_ENTRIES) {
        const pageUrl = `${SITE_URL}/${page.route}`;
        const dir = path.join(outDir, page.route);
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(
          path.join(dir, 'index.html'),
          applyMeta(indexHtml, {
            title: page.title,
            description: page.description,
            url: pageUrl,
            image: resolveOgImageUrl(outDir, `${page.route}.png`),
            imageAlt: page.title,
            jsonLd: {
              '@context': 'https://schema.org',
              '@type': 'WebPage',
              name: page.title,
              description: page.description,
              url: pageUrl,
              isPartOf: {
                '@type': 'WebSite',
                name: 'd3vo.ru',
                url: SITE_URL,
              },
            },
          })
        );
      }

      const manifestPath = path.join(outDir, 'blog-manifest.json');
      const slugs: string[] = fs.existsSync(manifestPath)
        ? (JSON.parse(fs.readFileSync(manifestPath, 'utf8')).posts ?? []).map(
            (post: { slug: string }) => post.slug
          )
        : [];

      fs.writeFileSync(path.join(outDir, 'sitemap.xml'), buildSitemap(slugs));
    },
  };
}
