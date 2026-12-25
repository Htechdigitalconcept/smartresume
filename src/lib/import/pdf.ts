/**
 * PDF text extraction that reconstructs reading order: items are grouped into lines,
 * two-column layouts are read column by column, and wrapped bullet lines are rejoined.
 */
import { BULLET_PATTERN, toLine, type ExtractedDocument, type ImportedLine } from './types';

/** A run of text on a page, measured from the bottom-left corner as PDFs are. */
export interface Piece {
  str: string;
  x: number;
  y: number;
  width: number;
  size: number;
}

interface PdfLine {
  x: number;
  y: number;
  /** x where the text starts after any bullet glyph */
  textX: number;
  size: number;
  right: number;
  text: string;
  bullet: boolean;
}

export const TWO_COLUMNS = 'A two-column layout was detected and read column by column — please check the order.';

const DATE_LIKE =
  /(\b(19|20)\d{2}\b|present|current|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/i;

export interface PdfTextOptions {
  /** Worker is configured by the caller in the browser; tests run without one. */
  data: Uint8Array;
}

/** Lines of one page in reading order, from text positions (from a PDF or from OCR). */
export function layoutPage(pieces: Piece[], pageWidth: number): { lines: ImportedLine[]; columns: number } {
  const columns = splitColumns(pieces, pageWidth);
  return { lines: columns.flatMap((column) => mergeWrapped(toPdfLines(column), pageWidth)), columns: columns.length };
}

async function loadPdfjs() {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  if (typeof window !== 'undefined' && !pdfjs.GlobalWorkerOptions.workerSrc) {
    const worker = await import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url');
    pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  }
  return pdfjs;
}

/** Draws the pages of a scanned PDF so their text can be recognised. */
export async function renderPdfPages(data: Uint8Array, maxPages: number): Promise<HTMLCanvasElement[]> {
  const pdfjs = await loadPdfjs();
  const wasmUrl = new URL(`${import.meta.env.BASE_URL}ocr/`, window.location.href).href;
  const task = pdfjs.getDocument({ data: data.slice(), verbosity: 0, wasmUrl });
  const pdf = await task.promise;
  const pages: HTMLCanvasElement[] = [];
  try {
    for (let n = 1; n <= Math.min(pdf.numPages, maxPages); n++) {
      const page = await pdf.getPage(n);
      const natural = page.getViewport({ scale: 1 });
      // Fit inside a 1800×3600 box: a page with a monstrous aspect ratio must
      // not force a gigapixel canvas (and a frozen tab) when recognised.
      const scale = Math.min(1800 / Math.max(1, natural.width), 3600 / Math.max(1, natural.height));
      const viewport = page.getViewport({ scale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      await page.render({ canvas, viewport }).promise;
      pages.push(canvas);
    }
  } finally {
    await task.destroy();
  }
  return pages;
}

export async function extractPdfText({ data }: PdfTextOptions): Promise<ExtractedDocument> {
  const pdfjs = await loadPdfjs();
  const task = pdfjs.getDocument({ data: data.slice(), verbosity: 0 });
  let pdf;
  try {
    pdf = await task.promise;
  } catch (error) {
    const name = (error as { name?: string })?.name;
    if (name === 'PasswordException') {
      throw new Error('This PDF is password-protected. Remove the password and try again.', { cause: error });
    }
    throw new Error('This file could not be read as a PDF.', { cause: error });
  }

  const lines: ImportedLine[] = [];
  const warnings: string[] = [];
  let characters = 0;
  for (let n = 1; n <= Math.min(pdf.numPages, 10); n++) {
    const page = await pdf.getPage(n);
    const { width } = page.getViewport({ scale: 1 });
    const content = await page.getTextContent();
    const pieces: Piece[] = [];
    for (const item of content.items) {
      if (!('str' in item) || !item.str.trim()) continue;
      const [a, b, , , x, y] = item.transform as number[];
      pieces.push({ str: item.str, x: x!, y: y!, width: item.width, size: Math.hypot(a!, b!) || item.height || 10 });
      characters += item.str.trim().length;
    }
    const layout = layoutPage(pieces, width);
    if (layout.columns > 1) warnings.push(TWO_COLUMNS);
    lines.push(...layout.lines);
  }
  if (pdf.numPages > 10) warnings.push('Only the first 10 pages were read.');
  await task.destroy();

  const scanned = characters < 40;
  if (scanned) warnings.push('Almost no selectable text was found. This PDF is probably a scanned image.');
  return {
    format: 'pdf',
    lines,
    text: lines.map((l) => (l.kind === 'bullet' ? `• ${l.text}` : l.text)).join('\n'),
    warnings: [...new Set(warnings)],
    scanned,
  };
}

/** Detects a vertical gutter that splits most of the page into two columns. */
function splitColumns(pieces: Piece[], pageWidth: number): Piece[][] {
  if (pieces.length < 20) return [pieces];
  const top = Math.max(...pieces.map((p) => p.y));
  const bottom = Math.min(...pieces.map((p) => p.y));
  const body = pieces.filter((p) => p.y < top - (top - bottom) * 0.12);
  for (let fraction = 0.28; fraction <= 0.72; fraction += 0.01) {
    const gutter = pageWidth * fraction;
    const crossing = body.filter((p) => p.x < gutter - 2 && p.x + p.width > gutter + 2).length;
    if (crossing > body.length * 0.02) continue;
    const left = body.filter((p) => p.x + p.width <= gutter + 2);
    const right = body.filter((p) => p.x >= gutter - 2);
    if (left.length < body.length * 0.2 || right.length < body.length * 0.2) continue;
    const rows = new Set(right.map((p) => Math.round(p.y / 4)));
    if (rows.size < 8) continue;
    // Right-aligned dates in a single-column resume are not a second column.
    const dateShare = right.filter((p) => DATE_LIKE.test(p.str)).length / right.length;
    if (dateShare > 0.3) continue;
    // Both columns should span a good part of the page height.
    const span = (list: Piece[]) => Math.max(...list.map((p) => p.y)) - Math.min(...list.map((p) => p.y));
    if (span(left) < (top - bottom) * 0.35 || span(right) < (top - bottom) * 0.35) continue;

    const header = pieces.filter((p) => !body.includes(p) || (p.x < gutter && p.x + p.width > gutter));
    const l = pieces.filter((p) => !header.includes(p) && p.x + p.width <= gutter + 2);
    const r = pieces.filter((p) => !header.includes(p) && !l.includes(p));
    return [header, l, r].filter((c) => c.length);
  }
  return [pieces];
}

function toPdfLines(pieces: Piece[]): PdfLine[] {
  const sorted = [...pieces].sort((a, b) => b.y - a.y || a.x - b.x);
  const groups: Piece[][] = [];
  for (const piece of sorted) {
    const group = groups.at(-1);
    if (group && Math.abs(group[0]!.y - piece.y) <= Math.max(2, group[0]!.size * 0.45)) group.push(piece);
    else groups.push([piece]);
  }

  return groups.map((group) => {
    group.sort((a, b) => a.x - b.x);
    let text = '';
    let end = group[0]!.x;
    let textX = group[0]!.x;
    let sawGlyph = false;
    for (const p of group) {
      const gap = p.x - end;
      if (text) {
        if (gap > p.size * 2.2) text += '\t';
        else if (gap > p.size * 0.15 && !text.endsWith(' ') && !p.str.startsWith(' ')) text += ' ';
      }
      // Record where the words of a bulleted line begin (for continuation lines).
      const isGlyph = !text && BULLET_PATTERN.test(`${p.str} `) && p.str.trim().length <= 2;
      if (isGlyph) sawGlyph = true;
      else if (sawGlyph && textX === group[0]!.x) textX = p.x;
      text += p.str;
      end = p.x + p.width;
    }
    const bullet = BULLET_PATTERN.test(text);
    return {
      x: group[0]!.x,
      y: group[0]!.y,
      textX,
      right: end,
      size: Math.max(...group.map((p) => p.size)),
      text: text.trim(),
      bullet,
    };
  });
}

const isLabel = (text: string) => text.length < 40 && text === text.toUpperCase() && /\p{Lu}{3}/u.test(text);

/** Joins lines that are visual wraps of the previous bullet or sentence. */
function mergeWrapped(lines: PdfLine[], pageWidth: number): ImportedLine[] {
  const out: (ImportedLine & { source: PdfLine; last: PdfLine })[] = [];
  const maxRight = Math.max(...lines.map((l) => l.right), 0);
  for (const line of lines) {
    const prev = out.at(-1);
    // Never fold contact details into another line, or anything into a heading.
    const standalone = /@|https?:|www\.|linkedin\.com|github\.com/i.test(line.text);
    if (prev && !line.bullet && !standalone && !isLabel(prev.text)) {
      const p = prev.last;
      const gap = p.y - line.y;
      const closeBelow = gap > 0 && gap <= p.size * 1.9 && Math.abs(line.size - p.size) < 0.8;
      // A wrapped line: the previous one ran near the right edge and did not finish a sentence.
      const reachedEdge = p.right >= Math.min(maxRight, pageWidth) - p.size * 9;
      const unfinished = !/[.:!?]$/.test(p.text);
      const startsLower = /^[\p{Ll}(&]/u.test(line.text);
      const hanging = prev.kind === 'bullet' && line.x > prev.source.x + 3;
      if (closeBelow && !line.text.includes('\t') && ((reachedEdge && unfinished && (startsLower || hanging)) || (hanging && startsLower))) {
        prev.text = prev.text.endsWith('-') && startsLower ? prev.text + line.text : `${prev.text} ${line.text}`;
        prev.last = line;
        continue;
      }
    }
    out.push({ ...toLine(line.text), source: line, last: line });
  }
  return out.map(({ text, kind }) => ({ text, kind }));
}
