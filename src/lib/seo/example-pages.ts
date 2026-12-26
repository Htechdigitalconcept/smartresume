/**
 * Everything the per-role example pages (/examples/<id>) need for search engines:
 * titles, descriptions, canonical URLs, Open Graph data, structured data (JSON-LD),
 * the crawlable static HTML injected before JavaScript runs, and the sitemap.
 *
 * At build time `scripts/prerender.mjs` uses {@link renderExampleHtml} to write one
 * static page per example into dist/, so Google finds a titled, described page at
 * /examples/<role> immediately instead of waiting for the app to render.
 */
import type { ExampleResume } from '@/lib/examples/library';
import { TEMPLATE_LIST } from '@/lib/templates/registry';

/** Mirrors the SITE_URL default in vite.config.ts; builders accept an override. */
export const DEFAULT_SITE_URL = 'https://smartresumes.vercel.app';

/** Public pages worth indexing alongside the per-role example pages. */
export const STATIC_PATHS = ['/', '/examples', '/templates', '/privacy', '/terms', '/guide', '/paye', '/test-sprint'];

const baseOf = (baseUrl: string) => baseUrl.replace(/\/+$/, '');

export const examplePath = (example: Pick<ExampleResume, 'id'>) => `/examples/${example.id}`;

export const exampleTitle = (example: Pick<ExampleResume, 'role'>) =>
  `${example.role} CV Example — Free Template | SmartResume`;

/** One-line meta description from the example's own summary (summaries are unique per role). */
export function exampleDescription(example: Pick<ExampleResume, 'summary'>, max = 155): string {
  const clean = example.summary.replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max);
  const lastSpace = cut.lastIndexOf(' ');
  return `${(lastSpace > 40 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`;
}

export interface ExampleMeta {
  title: string;
  description: string;
  canonical: string;
  ogImage: string;
}

export function exampleMeta(example: ExampleResume, baseUrl = DEFAULT_SITE_URL): ExampleMeta {
  const base = baseOf(baseUrl);
  const templateId = example.templateId ?? 'modern';
  return {
    title: exampleTitle(example),
    description: exampleDescription(example),
    canonical: `${base}${examplePath(example)}`,
    ogImage: `${base}/templates/${templateId}.webp`,
  };
}

/** Display name of the template an example starts from. */
export function templateName(example: Pick<ExampleResume, 'templateId'>): string {
  return TEMPLATE_LIST.find((t) => t.id === (example.templateId ?? 'modern'))?.name ?? 'Modern';
}

/** Section labels for the "What's in this CV" checklist, derived from the example data. */
export function exampleSections(example: ExampleResume): string[] {
  const bulletCount = example.experience.reduce((n, e) => n + e.bullets.length, 0);
  const sections = [
    'Professional summary',
    `Work experience (${bulletCount} achievement bullets)`,
    'Education',
    `Skills (${example.skills.length} listed)`,
  ];
  if (example.projects?.length) sections.push(`Projects (${example.projects.length})`);
  if (example.certifications?.length) sections.push(`Licences & certifications (${example.certifications.length})`);
  if (example.publications?.length) sections.push(`Publications (${example.publications.length})`);
  if (example.awards?.length) sections.push(`Awards (${example.awards.length})`);
  if (example.volunteer?.length) sections.push(`Volunteer experience (${example.volunteer.length})`);
  if (example.languages?.length) sections.push(`Languages (${example.languages.length})`);
  for (const custom of example.customSections ?? []) sections.push(custom.heading);
  return sections;
}

/** Same-category examples first (editorial order), then the rest — for "more like this" links. */
export function relatedExamples(example: ExampleResume, all: ExampleResume[], limit = 4): ExampleResume[] {
  const sameCategory = all.filter((e) => e.id !== example.id && e.category === example.category);
  const rest = all.filter((e) => e.id !== example.id && e.category !== example.category);
  return [...sameCategory, ...rest].slice(0, limit);
}

/** WebPage + BreadcrumbList structured data for one example page. */
export function exampleJsonLd(example: ExampleResume, baseUrl = DEFAULT_SITE_URL) {
  const base = baseOf(baseUrl);
  const meta = exampleMeta(example, base);
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebPage',
        '@id': `${meta.canonical}#page`,
        url: meta.canonical,
        name: meta.title,
        description: meta.description,
        inLanguage: 'en',
        isPartOf: { '@type': 'WebSite', name: 'SmartResume', url: `${base}/` },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: `${base}/` },
          { '@type': 'ListItem', position: 2, name: 'Example resumes', item: `${base}/examples` },
          { '@type': 'ListItem', position: 3, name: `${example.role} CV Example`, item: meta.canonical },
        ],
      },
    ],
  };
}

const escText = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const escAttr = (s: string) => escText(s).replace(/"/g, '&quot;');

/**
 * The crawlable/no-JavaScript content placed inside #root of the prerendered page.
 * React replaces it on mount; until then (or without JavaScript) visitors and
 * crawlers see the real summary, sections and skills instead of an empty shell.
 */
export function staticExampleHtml(example: ExampleResume, baseUrl = DEFAULT_SITE_URL): string {
  const base = baseOf(baseUrl);
  const lines: string[] = [
    `<nav><a href="${base}/">Home</a> &rsaquo; <a href="${base}/examples">Example resumes</a> &rsaquo; ${escText(example.role)}</nav>`,
    `<h1>${escText(example.role)} CV Example</h1>`,
    `<p>${escText(example.summary)}</p>`,
    `<h2>What&rsquo;s in this CV</h2>`,
    `<ul>${exampleSections(example)
      .map((s) => `<li>${escText(s)}</li>`)
      .join('')}</ul>`,
    `<h2>Skills</h2>`,
    `<p>${escText(example.skills.join(', '))}</p>`,
    `<h2>Bullet examples</h2>`,
    `<ul>${example.experience
      .flatMap((e) => e.bullets)
      .map((b) => `<li>${escText(b)}</li>`)
      .join('')}</ul>`,
  ];
  if (example.education?.length) {
    lines.push(
      `<h2>Education</h2>`,
      `<ul>${example.education
        .map((e) => `<li>${escText([e.degree, e.field, e.school].filter(Boolean).join(', '))}${e.end ? ` (${escText(e.end)})` : ''}</li>`)
        .join('')}</ul>`,
    );
  }
  if (example.certifications?.length) {
    lines.push(
      `<h2>Licences &amp; certifications</h2>`,
      `<ul>${example.certifications
        .map((c) => `<li>${escText(c.name)} — ${escText(c.issuer)}${c.date ? ` (${escText(c.date)})` : ''}</li>`)
        .join('')}</ul>`,
    );
  }
  lines.push(
    `<p><a href="${base}${examplePath(example)}">Open the interactive ${escText(example.role)} CV example</a> &middot; <a href="${base}/examples">Browse all 50 example resumes</a> &middot; <a href="${base}/templates">See CV templates</a></p>`,
  );
  return `<main style="font-family:system-ui,sans-serif;max-width:760px;margin:2rem auto;padding:0 1rem;line-height:1.6">${lines.join('\n')}</main>`;
}

/**
 * Turns the built index.html into the static page for one example: per-role title,
 * description, canonical and social tags, JSON-LD, the template thumbnail as the
 * social image, and crawlable content inside #root.
 */
export function renderExampleHtml(template: string, example: ExampleResume, baseUrl = DEFAULT_SITE_URL): string {
  const base = baseOf(baseUrl);
  const meta = exampleMeta(example, base);
  const imageAlt = `${example.role} CV built with the ${templateName(example)} template`;
  let html = template;
  const swapAttr = (re: RegExp, value: string) => {
    html = html.replace(re, (_m, pre: string, post: string) => `${pre}${escAttr(value)}${post}`);
  };
  html = html.replace(/<title>[^<]*<\/title>/, `<title>${escText(meta.title)}</title>`);
  swapAttr(/(<meta\s+name="title"\s+content=")[^"]*(")/, meta.title);
  swapAttr(/(<meta\s+name="description"\s+content=")[^"]*(")/, meta.description);
  swapAttr(/(<meta\s+property="og:title"\s+content=")[^"]*(")/, meta.title);
  swapAttr(/(<meta\s+property="og:description"\s+content=")[^"]*(")/, meta.description);
  swapAttr(/(<meta\s+property="og:url"\s+content=")[^"]*(")/, meta.canonical);
  swapAttr(/(<meta\s+property="og:image"\s+content=")[^"]*(")/, meta.ogImage);
  swapAttr(/(<meta\s+property="og:image:alt"\s+content=")[^"]*(")/, imageAlt);
  swapAttr(/(<meta\s+name="twitter:title"\s+content=")[^"]*(")/, meta.title);
  swapAttr(/(<meta\s+name="twitter:description"\s+content=")[^"]*(")/, meta.description);
  swapAttr(/(<meta\s+name="twitter:url"\s+content=")[^"]*(")/, meta.canonical);
  swapAttr(/(<meta\s+name="twitter:image"\s+content=")[^"]*(")/, meta.ogImage);
  swapAttr(/(<meta\s+name="twitter:image:alt"\s+content=")[^"]*(")/, imageAlt);
  swapAttr(/(<link\s+rel="canonical"\s+href=")[^"]*(")/, meta.canonical);
  // Template thumbnails are A4 proportions, not the 1200x630 card the base page declares.
  html = html.replace(/<meta\s+property="og:image:(width|height)"[^>]*>\n?/g, '');
  const jsonLd = `<script type="application/ld+json">${JSON.stringify(exampleJsonLd(example, base)).replace(/</g, '\\u003c')}</script>`;
  html = html.replace('</head>', `    ${jsonLd}\n  </head>`);
  html = html.replace('<div id="root"></div>', `<div id="root">${staticExampleHtml(example, base)}</div>`);
  return html;
}

/** sitemap.xml for the given site-relative paths. */
export function sitemapXml(
  paths: string[],
  baseUrl = DEFAULT_SITE_URL,
  lastmod = new Date().toISOString().slice(0, 10),
): string {
  const base = baseOf(baseUrl);
  const urls = paths
    .map((p) => `  <url>\n    <loc>${escText(`${base}${p}`)}</loc>\n    <lastmod>${lastmod}</lastmod>\n  </url>`)
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}
