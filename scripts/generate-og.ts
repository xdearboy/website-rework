import fs from 'node:fs';
import path from 'node:path';
import matter from 'gray-matter';
import sharp from 'sharp';
import { escapeHtml } from '../plugins/lib/html-meta';
import { PAGE_META_ENTRIES } from '../plugins/lib/page-meta-data';

const WIDTH = 1200;
const HEIGHT = 630;
const OUTPUT_DIR = path.resolve('public/og');
const CONTENT_DIR = path.resolve('content/blog');

interface CardSpec {
  filename: string;
  command: string;
  title: string;
  description: string;
  badges: string[];
}

function wrapText(text: string, maxChars: number, maxLines: number): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = '';
  let truncated = false;

  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (next.length <= maxChars) {
      current = next;
    } else if (lines.length + 1 < maxLines) {
      if (current) lines.push(current);
      current = word;
    } else {
      truncated = true;
      break;
    }
  }

  if (current) {
    lines.push(current);
  }

  if (truncated && lines.length > 0) {
    const last = lines[lines.length - 1];
    lines[lines.length - 1] =
      last.length > maxChars - 1 ? `${last.slice(0, maxChars - 1)}…` : `${last}…`;
  }

  return lines;
}

function buildDotPattern(): string {
  const dots: string[] = [];
  for (let y = 32; y < HEIGHT; y += 32) {
    for (let x = 32; x < WIDTH; x += 32) {
      dots.push(`<circle cx="${x}" cy="${y}" r="1.2" fill="#313244" />`);
    }
  }
  return dots.join('');
}

const DOT_PATTERN = buildDotPattern();

function renderCardSvg(spec: CardSpec): string {
  const isLongTitle = spec.title.length > 24;
  const titleFontSize = isLongTitle ? 42 : 54;
  const titleMaxChars = isLongTitle ? 36 : 26;
  const titleLineHeight = isLongTitle ? 56 : 70;
  const titleLines = wrapText(spec.title, titleMaxChars, 2);
  const descLines = wrapText(spec.description, 64, 2);
  const badges = spec.badges.slice(0, 4);

  const titleStartY = 260;
  const descStartY = titleStartY + titleLines.length * titleLineHeight + 24;

  const titleMarkup = titleLines
    .map((line, index) => {
      const y = titleStartY + index * titleLineHeight;
      const isLast = index === titleLines.length - 1;
      const cursor = isLast ? ' <tspan fill="#cba6f7">█</tspan>' : '';
      return `<text x="110" y="${y}" font-family="JetBrains Mono, Menlo, Monaco, monospace" font-size="${titleFontSize}" font-weight="700" fill="#cba6f7">${escapeHtml(line)}${cursor}</text>`;
    })
    .join('\n  ');

  const descMarkup = descLines
    .map(
      (line, index) =>
        `<text x="110" y="${descStartY + index * 36}" font-family="JetBrains Mono, Menlo, Monaco, monospace" font-size="24" fill="#cdd6f4">${escapeHtml(line)}</text>`
    )
    .join('\n  ');

  let badgeX = 110;
  const badgesMarkup = badges
    .map((badge) => {
      const text = `#${badge}`;
      const width = Math.max(76, text.length * 13 + 28);
      const rect = `<rect x="${badgeX}" y="514" width="${width}" height="36" rx="8" fill="#313244" stroke="#45475a" stroke-width="1" />
  <text x="${badgeX + width / 2}" y="538" text-anchor="middle" font-family="JetBrains Mono, Menlo, Monaco, monospace" font-size="18" fill="#a6adc8">${escapeHtml(text)}</text>`;
      badgeX += width + 12;
      return rect;
    })
    .join('\n  ');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}">
  <rect width="${WIDTH}" height="${HEIGHT}" fill="#1e1e2e" />
  ${DOT_PATTERN}
  <rect x="28" y="28" width="1144" height="574" rx="18" fill="none" stroke="#45475a" stroke-width="2" />
  <text x="110" y="165" font-family="JetBrains Mono, Menlo, Monaco, monospace" font-size="24" fill="#7f849c">${escapeHtml(spec.command)}</text>
  ${titleMarkup}
  ${descMarkup}
  ${badgesMarkup}
  <text x="1090" y="540" text-anchor="end" font-family="JetBrains Mono, Menlo, Monaco, monospace" font-size="22" fill="#7f849c">d3vo.ru // @xdearboy</text>
</svg>`;
}

async function writeCardPng(spec: CardSpec): Promise<void> {
  const svg = renderCardSvg(spec);
  await sharp(Buffer.from(svg))
    .png({ compressionLevel: 9 })
    .toFile(path.join(OUTPUT_DIR, spec.filename));
}

function loadBlogCards(): CardSpec[] {
  if (!fs.existsSync(CONTENT_DIR)) return [];

  return fs
    .readdirSync(CONTENT_DIR)
    .filter((file) => file.endsWith('.md') && !file.endsWith('.en.md'))
    .map((file) => {
      const slug = file.replace(/\.md$/, '');
      const raw = fs.readFileSync(path.join(CONTENT_DIR, file), 'utf8');
      const { data, content } = matter(raw);
      const title = typeof data.title === 'string' ? data.title : slug;
      const excerpt =
        typeof data.excerpt === 'string' && data.excerpt.trim()
          ? data.excerpt.trim()
          : content.replace(/\s+/g, ' ').trim().slice(0, 140);
      const tags = Array.isArray(data.tags)
        ? data.tags.filter((tag): tag is string => typeof tag === 'string')
        : [];

      return {
        filename: `blog-${slug}.png`,
        command: `~/portfolio $ cat ./blog/${slug}.md`,
        title,
        description: excerpt,
        badges: tags.length > 0 ? tags : ['blog'],
      };
    });
}

async function main(): Promise<void> {
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });

  const pageCards: CardSpec[] = PAGE_META_ENTRIES.map((page) => ({
    filename: `${page.route}.png`,
    command: page.ogCommand,
    title: page.title.replace(/ — xdearboy$/, ''),
    description: page.description,
    badges: [page.route, 'd3vo.ru'],
  }));

  const allCards = [...pageCards, ...loadBlogCards()];
  await Promise.all(allCards.map(writeCardPng));
  console.log(`Generated ${allCards.length} OG PNG cards in public/og/`);
}

await main();
