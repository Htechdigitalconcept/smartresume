/**
 * Pulls a job advert out of a web page: structured JobPosting JSON-LD when the
 * page carries it (most major job boards do), otherwise the readable text with
 * navigation, menus and scripts stripped away. Pure functions — no network —
 * so the same code runs in the browser, the dev server and the API function.
 */

export interface ExtractedJob {
  title: string;
  company: string;
  text: string;
}

export const MAX_JOB_TEXT = 20_000;

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ndash: '–',
  mdash: '—',
  rsquo: '’',
  lsquo: '‘',
  rdquo: '”',
  ldquo: '“',
  hellip: '…',
  middot: '·',
};

export function decodeEntities(input: string): string {
  // Out-of-range code points (&#x110000;) must not throw on hostile pages.
  const fromCode = (m: string, n: number) =>
    Number.isInteger(n) && n >= 0 && n <= 0x10ffff && !(n >= 0xd800 && n <= 0xdfff) ? String.fromCodePoint(n) : m;
  return input
    .replace(/&#x([0-9a-f]+);/gi, (m, hex: string) => fromCode(m, Number.parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (m, dec: string) => fromCode(m, Number.parseInt(dec, 10)))
    .replace(/&([a-z][a-z0-9]*);/gi, (m, name: string) => ENTITIES[name.toLowerCase()] ?? m);
}

/** Depth-capped: crafted JSON-LD nested 20k deep must not overflow the stack. */
const MAX_DEPTH = 32;

const asText = (value: unknown, depth = 0): string => {
  if (depth > MAX_DEPTH) return '';
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) return value.map((v) => asText(v, depth + 1)).filter(Boolean).join(' ');
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    return asText(record.name ?? record.text ?? '', depth + 1);
  }
  return '';
};

const clean = (text: string): string =>
  decodeEntities(text)
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_JOB_TEXT);

/**
 * The contents of every JSON-LD script block, found with a linear scan.
 * (A lazy regex over an attacker-controlled 2 MB page is quadratic when
 * closing tags are missing — measured at ~1 minute of CPU per request.)
 */
function ldJsonBlocks(html: string): string[] {
  const blocks: string[] = [];
  const lower = html.toLowerCase();
  let i = 0;
  for (;;) {
    const start = lower.indexOf('<script', i);
    if (start === -1) break;
    const gt = html.indexOf('>', start);
    if (gt === -1) break;
    const close = lower.indexOf('</script', gt);
    if (close === -1) break;
    if (/type\s*=\s*["']application\/ld\+json["']/.test(lower.slice(start, gt))) blocks.push(html.slice(gt + 1, close));
    i = close + 9;
  }
  return blocks;
}

/** JobPosting JSON-LD, shaped {"@type":"JobPosting", title, hiringOrganization, description}. */
export function jobFromJsonLd(html: string): ExtractedJob | null {
  for (const raw of ldJsonBlocks(html)) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw.trim());
    } catch {
      continue;
    }
    const candidates: Record<string, unknown>[] = [];
    const collect = (value: unknown, depth = 0) => {
      if (depth > MAX_DEPTH) return;
      if (Array.isArray(value)) value.forEach((v) => collect(v, depth + 1));
      else if (value && typeof value === 'object') {
        const record = value as Record<string, unknown>;
        const type = record['@type'];
        if (type === 'JobPosting' || (Array.isArray(type) && type.includes('JobPosting'))) candidates.push(record);
        if (record['@graph']) collect(record['@graph'], depth + 1);
      }
    };
    collect(parsed);
    for (const job of candidates) {
      const description = clean(asText(job.description).replace(/<[^>]+>/g, ' '));
      if (!description) continue;
      return {
        title: clean(asText(job.title)),
        company: clean(asText(job.hiringOrganization)),
        text: description,
      };
    }
  }
  return null;
}

const BLOCK_TAGS = /<\/(p|div|li|tr|h[1-6]|section|article|br|blockquote)>/gi;

const STRIPPED_TAGS = new Set(['script', 'style', 'nav', 'header', 'footer', 'form', 'noscript', 'svg', 'iframe']);

/**
 * Removes comments and whole script/style/nav/etc. elements in one linear
 * pass. The previous regex pair was quadratic on pages with unclosed tags
 * (measured: 52 s for scripts, 109 s for comments on a ~1.6 MB hostile page).
 * An unclosed stripped element swallows the rest of the page, matching how
 * browsers treat <script> content.
 */
function stripBlocks(html: string): string {
  const lower = html.toLowerCase();
  let out = '';
  let i = 0;
  for (;;) {
    const lt = html.indexOf('<', i);
    if (lt === -1) return out + html.slice(i);
    out += html.slice(i, lt);
    if (html.startsWith('<!--', lt)) {
      const end = html.indexOf('-->', lt + 4);
      if (end === -1) return out;
      i = end + 3;
      continue;
    }
    let j = lt + 1;
    if (html[j] === '/') j++;
    let name = '';
    while (j < html.length && /[a-z]/i.test(html[j]!)) {
      name += lower[j];
      j++;
    }
    if (name && STRIPPED_TAGS.has(name) && html[lt + 1] !== '/') {
      out += ' ';
      const close = lower.indexOf(`</${name}`, j);
      if (close === -1) return out;
      const gt = html.indexOf('>', close);
      if (gt === -1) return out;
      i = gt + 1;
      continue;
    }
    out += '<';
    i = lt + 1;
  }
}

export function htmlToText(html: string): string {
  return decodeEntities(
    stripBlocks(html)
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(BLOCK_TAGS, '\n')
      .replace(/<[^>]+>/g, ' '),
  )
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .filter(Boolean)
    .join('\n')
    .slice(0, MAX_JOB_TEXT);
}

/** Page <title>, minus the "| Company | Job Board" suffixes job sites append. */
export function pageTitle(html: string): string {
  const match = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  if (!match) return '';
  return clean(match[1]!)
    .split(/\s[|·–—-]\s/)[0]!
    .trim();
}

export function extractJob(html: string): ExtractedJob {
  const fromSchema = jobFromJsonLd(html);
  if (fromSchema) return fromSchema;
  const heading = /<h1[^>]*>([\s\S]*?)<\/h1>/i.exec(html);
  const fromHeading = heading ? clean(heading[1]!.replace(/<[^>]+>/g, ' ')) : '';
  return {
    title: fromHeading || pageTitle(html),
    company: '',
    text: htmlToText(html),
  };
}
