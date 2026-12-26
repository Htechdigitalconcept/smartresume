import { describe, expect, it } from 'vitest';
import { EXAMPLES, type ExampleResume } from '@/lib/examples/library';
import {
  exampleDescription,
  exampleJsonLd,
  exampleMeta,
  examplePath,
  exampleSections,
  relatedExamples,
  renderExampleHtml,
  sitemapXml,
  STATIC_PATHS,
} from '@/lib/seo/example-pages';

const byId = (id: string) => EXAMPLES.find((e) => e.id === id)!;
const fake = (overrides: Partial<ExampleResume>): ExampleResume => ({ ...byId('accountant'), ...overrides });

describe('example page meta', () => {
  it('builds title, description, canonical and social image per role', () => {
    const accountant = byId('accountant');
    const meta = exampleMeta(accountant);
    expect(meta.title).toContain('Accountant CV Example');
    expect(meta.title).toContain('SmartResume');
    expect(meta.description.length).toBeLessThanOrEqual(160);
    expect(meta.description.startsWith('Detail-driven accountant')).toBe(true);
    expect(meta.canonical).toBe('https://smartresumes.vercel.app/examples/accountant');
    // No explicit template on this example: falls back to the default template image.
    expect(meta.ogImage).toBe('https://smartresumes.vercel.app/templates/modern.webp');

    const dev = exampleMeta(byId('web3-smart-contract-developer'));
    expect(dev.ogImage).toBe('https://smartresumes.vercel.app/templates/technical.webp');
    expect(dev.canonical).toBe('https://smartresumes.vercel.app/examples/web3-smart-contract-developer');
  });

  it('truncates long summaries at a word boundary for the meta description', () => {
    const long = fake({ summary: `word ${'filler '.repeat(60)}end` });
    const description = exampleDescription(long);
    expect(description.length).toBeLessThanOrEqual(156);
    expect(description.endsWith('…')).toBe(true);
    expect(description).not.toContain(' end');
  });

  it('gives every example a unique title and canonical path', () => {
    const titles = EXAMPLES.map((e) => exampleMeta(e).title);
    const paths = EXAMPLES.map((e) => examplePath(e));
    expect(new Set(titles).size).toBe(EXAMPLES.length);
    expect(new Set(paths).size).toBe(EXAMPLES.length);
    expect(STATIC_PATHS).toContain('/examples');
    expect(STATIC_PATHS).toContain('/guide');
  });
});

describe('example structured data and related links', () => {
  it('emits WebPage + BreadcrumbList JSON-LD ending at the canonical URL', () => {
    const jsonLd = exampleJsonLd(byId('nurse')) as unknown as {
      '@graph': [
        { '@type': string; url: string; name: string },
        { '@type': string; itemListElement: { position: number; name: string; item: string }[] },
      ];
    };
    expect(jsonLd['@graph'][0]!['@type']).toBe('WebPage');
    expect(jsonLd['@graph'][0]!.url).toBe('https://smartresumes.vercel.app/examples/nurse');
    const crumbs = jsonLd['@graph'][1]!.itemListElement;
    expect(crumbs.map((c) => c.position)).toEqual([1, 2, 3]);
    expect(crumbs[2]!.item).toBe('https://smartresumes.vercel.app/examples/nurse');
    expect(crumbs[2]!.name).toContain('Nurse');
  });

  it('puts same-category examples first, excluding the example itself', () => {
    const related = relatedExamples(byId('accountant'), EXAMPLES);
    expect(related).toHaveLength(4);
    expect(related.map((e) => e.id)).not.toContain('accountant');
    expect(related[0]!.category).toBe('Finance');
    expect(related[1]!.category).toBe('Finance');
    expect(relatedExamples(byId('accountant'), EXAMPLES, 2)).toHaveLength(2);
  });

  it('lists only the sections the example actually has', () => {
    const accountantSections = exampleSections(byId('accountant'));
    expect(accountantSections).toContain('Education');
    expect(accountantSections).toContain('Licences & certifications (2)');
    expect(accountantSections).toContain('Volunteer experience (1)');

    const retailSections = exampleSections(byId('retail-sales-associate'));
    expect(retailSections.some((s) => s.startsWith('Licences'))).toBe(false);
    expect(retailSections).toContain('Awards (1)');
  });
});

describe('prerendered example HTML', () => {
  const template = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <title>Generic title</title>
    <meta
      name="description"
      content="Generic description"
    />
    <meta property="og:title" content="Generic OG" />
    <meta property="og:image" content="https://smartresumes.vercel.app/og-image.png" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:image:alt" content="Generic alt" />
    <meta name="twitter:description" content="Generic Twitter" />
    <link rel="canonical" href="https://smartresumes.vercel.app/" />
  </head>
  <body>
    <div id="root"></div>
  </body>
</html>`;

  it('swaps in per-role meta, drops the 1200x630 dims, and injects JSON-LD + content', () => {
    const html = renderExampleHtml(template, byId('nurse'));
    expect(html).toContain('<title>Nurse CV Example');
    expect(html).not.toContain('Generic description');
    expect(html).toContain('href="https://smartresumes.vercel.app/examples/nurse"');
    expect(html).toContain('content="https://smartresumes.vercel.app/templates/modern.webp"');
    expect(html).not.toContain('og:image:width');
    expect(html).toContain('type="application/ld+json"');
    expect(html).toContain('"@type":"BreadcrumbList"');
    // Crawlable content inside #root for no-JS visitors and crawlers.
    expect(html).toContain('<h1>Nurse CV Example</h1>');
    expect(html).toContain('Registered Nurse (RN)');
    expect(html).toContain('University of Benin');
    expect(html).toContain('Cared for 20\u201330 patients per shift');
  });

  it('escapes markup and quotes coming from example content', () => {
    const evil = fake({
      role: 'Dev "Ops"',
      summary: 'Evil </script><script>alert(1)</script> summary',
    });
    const html = renderExampleHtml(template, evil);
    expect(html).not.toContain('<script>alert(1)</script>');
    expect(html).toContain('&quot;');
    expect(html).toContain('&lt;/script&gt;');
  });
});

describe('sitemap', () => {
  it('lists static pages and every example with the build date', () => {
    const paths = ['/', '/examples', ...EXAMPLES.map((e) => examplePath(e)), '/templates', '/privacy'];
    const xml = sitemapXml(paths, 'https://smartresumes.vercel.app', '2026-12-25');
    expect(xml.match(/<url>/g)).toHaveLength(paths.length);
    expect(xml).toContain('<loc>https://smartresumes.vercel.app/examples/web3-community-manager</loc>');
    expect(xml).toContain('<lastmod>2026-12-25</lastmod>');
    expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
  });
});
