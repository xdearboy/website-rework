import fs from 'node:fs';
import path from 'node:path';
import { SITE_URL } from './page-meta-data';

export interface PageMeta {
  title: string;
  description: string;
  url: string;
  type?: 'website' | 'article';
  publishedTime?: string;
  image?: string;
  imageAlt?: string;
  tags?: string[];
  jsonLd?: Record<string, unknown>;
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function resolveOgImageUrl(outDir: string, filename: string): string {
  return fs.existsSync(path.join(outDir, 'og', filename))
    ? `${SITE_URL}/og/${filename}`
    : `${SITE_URL}/og.png`;
}

// rewrites the meta block of the built index.html for a single route
export function applyMeta(indexHtml: string, meta: PageMeta): string {
  const title = escapeHtml(meta.title);
  const description = escapeHtml(meta.description);
  const url = escapeHtml(meta.url);
  const type = meta.type ?? 'website';
  const image = meta.image ? escapeHtml(meta.image) : null;

  let html = indexHtml;

  html = html.replace(/<title>.*?<\/title>/, `<title>${title}</title>`);
  html = html.replace(
    /<meta name="description"\s+content="[^"]*"\s*\/>/,
    `<meta name="description" content="${description}" />`
  );
  html = html.replace(
    /<link rel="canonical" href="[^"]*" \/>/,
    `<link rel="canonical" href="${url}" />`
  );
  html = html.replace(
    /<meta property="og:type" content="[^"]*" \/>/,
    `<meta property="og:type" content="${type}" />`
  );
  html = html.replace(
    /<meta property="og:title" content="[^"]*" \/>/,
    `<meta property="og:title" content="${title}" />`
  );
  html = html.replace(
    /<meta\s+property="og:description"\s+content="[^"]*"\s*\/>/,
    `<meta property="og:description" content="${description}" />`
  );
  html = html.replace(
    /<meta property="og:url" content="[^"]*" \/>/,
    `<meta property="og:url" content="${url}" />`
  );
  html = html.replace(
    /<meta name="twitter:title" content="[^"]*" \/>/,
    `<meta name="twitter:title" content="${title}" />`
  );
  html = html.replace(
    /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/>/,
    `<meta name="twitter:description" content="${description}" />`
  );

  if (image) {
    html = html.replace(
      /<meta property="og:image" content="[^"]*" \/>/,
      `<meta property="og:image" content="${image}" />`
    );
    html = html.replace(
      /<meta name="twitter:image" content="[^"]*" \/>/,
      `<meta name="twitter:image" content="${image}" />`
    );
  }

  const extraTags: string[] = [];
  if (meta.imageAlt) {
    extraTags.push(`<meta property="og:image:alt" content="${escapeHtml(meta.imageAlt)}" />`);
  }
  if (meta.publishedTime) {
    extraTags.push(
      `<meta property="article:published_time" content="${escapeHtml(meta.publishedTime)}" />`
    );
  }
  for (const tag of meta.tags ?? []) {
    extraTags.push(`<meta property="article:tag" content="${escapeHtml(tag)}" />`);
  }
  if (meta.jsonLd) {
    const safeJson = JSON.stringify(meta.jsonLd).replace(/</g, '\\u003c');
    extraTags.push(`<script type="application/ld+json">${safeJson}</script>`);
  }

  if (extraTags.length > 0) {
    html = html.replace('</head>', `  ${extraTags.join('\n  ')}\n</head>`);
  }

  return html;
}
