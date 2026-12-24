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
  return input
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex: string) => String.fromCodePoint(Number.parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_m, dec: string) => String.fromCodePoint(Number.parseInt(dec, 10)))
    .replace(/&([a-z][a-z0-9]*);/gi, (m, name: string) => ENTITIES[name.toLowerCase()] ?? m);
}

const asText = (value: unknown): string => {
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) return value.map(asText).filter(Boolean).join(' ');
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    return asText(record.name ?? record.text ?? '');
  }
  return '';
};

const clean = (text: string): string =>
  decodeEntities(text)
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_JOB_TEXT);

/** JobPosting JSON-LD, shaped {"@type":"JobPosting", title, hiringOrganization, description}. */
export function jobFromJsonLd(html: string): ExtractedJob | null {
  const blocks = [...html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)];
  for (const [, raw] of blocks) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw!.trim());
    } catch {
      continue;
    }
    const candidates: Record<string, unknown>[] = [];
    const collect = (value: unknown) => {
      if (Array.isArray(value)) value.forEach(collect);
      else if (value && typeof value === 'object') {
        const record = value as Record<string, unknown>;
        const type = record['@type'];
        if (type === 'JobPosting' || (Array.isArray(type) && type.includes('JobPosting'))) candidates.push(record);
        if (record['@graph']) collect(record['@graph']);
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

export function htmlToText(html: string): string {
  return decodeEntities(
    html
      .replace(/<!--[\s\S]*?-->/g, ' ')
      .replace(/<(script|style|nav|header|footer|form|noscript|svg|iframe)[\s\S]*?<\/\1>/gi, ' ')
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
