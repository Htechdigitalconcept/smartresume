/** DOCX extraction via mammoth (body) plus page headers, where contact details often live. */
import { toLine, type ExtractedDocument, type ImportedLine } from './types';

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

const decode = (s: string) =>
  s.replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e: string) => {
    if (e[0] === '#') {
      const code = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : m;
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });

/** Converts mammoth's simple HTML into lines, keeping headings, list items and table rows. */
export function htmlToLines(html: string): ImportedLine[] {
  const lines: ImportedLine[] = [];
  let buffer = '';
  let kind: ImportedLine['kind'] = 'text';
  const rowStack: { cells: string[][] }[] = [];
  let cell: string[] | null = null;

  const emit = () => {
    const text = buffer.replace(/[ \n\r]+/g, ' ').trim();
    buffer = '';
    if (!text) return;
    if (cell) cell.push(kind === 'bullet' ? `• ${text}` : text);
    else lines.push(toLine(text, kind));
  };

  const token = /<(\/?)([a-z][a-z0-9]*)[^>]*?(\/?)>|([^<]+)/gi;
  let match: RegExpExecArray | null;
  while ((match = token.exec(html))) {
    const [, closing, rawTag, , text] = match;
    if (text !== undefined) {
      buffer += decode(text);
      continue;
    }
    const tag = rawTag!.toLowerCase();
    if (/^(p|li|h[1-6])$/.test(tag)) {
      emit();
      kind = closing ? 'text' : tag === 'li' ? 'bullet' : tag.startsWith('h') ? 'heading' : kind === 'bullet' ? 'bullet' : 'text';
    } else if (tag === 'br') {
      emit();
    } else if (tag === 'tr') {
      if (!closing) rowStack.push({ cells: [] });
      else {
        const row = rowStack.pop();
        if (row) {
          const simple = row.cells.every((c) => c.length <= 1);
          if (simple) {
            const joined = row.cells.map((c) => c[0] ?? '').filter(Boolean).join('\t');
            if (joined) lines.push(toLine(joined));
          } else {
            // Layout tables: read each cell top to bottom.
            for (const c of row.cells) for (const t of c) lines.push(toLine(t));
          }
        }
      }
    } else if (tag === 'td' || tag === 'th') {
      emit();
      if (!closing) cell = [];
      else {
        rowStack.at(-1)?.cells.push(cell ?? []);
        cell = null;
      }
    }
  }
  emit();
  return lines;
}

type ZipFile = { async(type: 'string'): Promise<string>; _data?: { uncompressedSize?: number } };
type ZipArchive = { files: Record<string, ZipFile> };

/** A CV's XML expands to a few MB at most; a small crafted .docx can otherwise
 *  expand to gigabytes (a "zip bomb") trying to exhaust memory. */
const MAX_EXPANDED_BYTES = 25 * 1024 * 1024;
const MAX_ZIP_ENTRIES = 2000;

async function loadGuardedZip(data: ArrayBuffer): Promise<ZipArchive> {
  const { default: JSZip } = await import('jszip');
  const zip = (await JSZip.loadAsync(data)) as unknown as ZipArchive;
  const names = Object.keys(zip.files);
  let expanded = 0;
  for (const name of names) expanded += zip.files[name]!._data?.uncompressedSize ?? 0;
  if (names.length > MAX_ZIP_ENTRIES || expanded > MAX_EXPANDED_BYTES) {
    throw new Error('That Word file expands to an unreasonable size, so it was not opened. If it is a real CV, save it again from Word and try once more.');
  }
  return zip;
}

async function headerLines(zip: ZipArchive): Promise<ImportedLine[]> {
  const lines: ImportedLine[] = [];
  const headers = Object.keys(zip.files).filter((f) => /^word\/header\d*\.xml$/.test(f));
  for (const name of headers.sort()) {
    const xml = await zip.files[name]!.async('string');
    for (const paragraph of xml.split(/<\/w:p>/)) {
      const text = [...paragraph.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>|<w:tab\s*\/>/g)]
        .map((m) => (m[1] !== undefined ? decode(m[1]) : '\t'))
        .join('')
        .trim();
      if (text && !/^(page\s*)?\d+$/i.test(text) && !lines.some((l) => l.text === text)) lines.push(toLine(text));
    }
  }
  return lines;
}

export async function extractDocxText(data: ArrayBuffer): Promise<ExtractedDocument> {
  // Refuse zip bombs before mammoth inflates anything; the same archive then
  // serves the header scan below. A file that is not a zip at all falls through
  // to mammoth, which reports it in friendlier words.
  let zip: ZipArchive;
  try {
    zip = await loadGuardedZip(data);
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('That Word file expands')) throw error;
    zip = { files: {} };
  }
  const mammoth = (await import('mammoth')).default;
  let html: string;
  try {
    const input = typeof Buffer !== 'undefined' && typeof window === 'undefined'
      ? { buffer: Buffer.from(data) }
      : { arrayBuffer: data };
    ({ value: html } = await mammoth.convertToHtml(input, { convertImage: mammoth.images.imgElement(async () => ({ src: '' })) }));
  } catch {
    throw new Error('This file could not be read as a Word (.docx) document. Old .doc files are not supported — save as .docx first.');
  }
  const body = htmlToLines(html);
  const header = (await headerLines(zip).catch(() => [])).filter((h) => !body.slice(0, 8).some((b) => b.text === h.text));
  const lines = [...header, ...body];
  return { format: 'docx', lines, text: lines.map((l) => l.text).join('\n'), warnings: [] };
}
