/**
 * Reads CVs that are pictures: photos of a printed CV, or scanned PDFs. Tesseract runs
 * in this browser with files served by this site, so the images are not uploaded.
 */
import { layoutPage, TWO_COLUMNS, type Piece } from './pdf';
import { linesToText, type ExtractedDocument, type ImportedLine } from './types';

interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface OcrLine {
  bbox: Box;
  words: { text: string; confidence: number; bbox: Box }[];
}

/** A4 width in points, the unit the layout rules expect. */
const PAGE_WIDTH = 595;
/** Below this average, the text is likely to contain mistakes worth warning about. */
const HARD_TO_READ = 75;
export const MAX_OCR_PAGES = 5;

/** Bullets are often read as a stray letter or symbol before a capitalised word. */
const MISREAD_BULLET = /^(e|¢|o|°|©|®|»|«|=|\*|\+|@|•|·|–|-|—)$/;

/** Recognised lines of one page, rebuilt the same way as a PDF's text. */
export function layoutOcrPage(lines: OcrLine[], imageWidth: number): { lines: ImportedLine[]; columns: number } {
  const scale = PAGE_WIDTH / imageWidth;
  // Box heights vary with the letters in them; treat near-equal ones as the same text size.
  const heightOf = (line: OcrLine) => (line.bbox.y1 - line.bbox.y0) * scale * 1.25;
  const sorted = lines.map(heightOf).sort((a, b) => a - b);
  const body = sorted[Math.floor(sorted.length / 2)] ?? 10;

  const pieces: Piece[] = [];
  for (const line of lines) {
    const height = heightOf(line);
    const size = Math.abs(height - body) <= body * 0.35 ? body : height;
    const y = -((line.bbox.y0 + line.bbox.y1) / 2) * scale;
    // Specks and ruled lines come through as unsure punctuation.
    const words = line.words.filter((w) => w.text.trim() && (w.confidence >= 40 || /[\p{L}\p{N}•]/u.test(w.text)));
    words.forEach((word, i) => {
      const bulletMark = i === 0 && words.length > 1 && MISREAD_BULLET.test(word.text) && /^\p{Lu}/u.test(words[1]!.text);
      pieces.push({
        str: `${bulletMark ? '•' : word.text.trim()} `,
        x: word.bbox.x0 * scale,
        y,
        width: (word.bbox.x1 - word.bbox.x0) * scale,
        size,
      });
    });
  }
  const layout = layoutPage(pieces, PAGE_WIDTH);
  return { columns: layout.columns, lines: layout.lines.map((l) => ({ ...l, text: l.text.replace(/ *\t */g, '\t') })) };
}

/** Phone photos are bigger than needed; small images read better enlarged. */
export async function imageToCanvas(file: Blob): Promise<HTMLCanvasElement> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch (error) {
    throw new Error('This picture could not be opened. Save it as a JPG or PNG and try again.', { cause: error });
  }
  const long = Math.max(bitmap.width, bitmap.height);
  const scale = long > 2600 ? 2600 / long : bitmap.width < 1200 ? Math.min(2, 1600 / bitmap.width) : 1;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const context = canvas.getContext('2d')!;
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas;
}

export async function recognisePages(pages: HTMLCanvasElement[], onProgress: (message: string) => void): Promise<ExtractedDocument> {
  const { createWorker } = await import('tesseract.js');
  const base = new URL(`${import.meta.env.BASE_URL}ocr/`, window.location.href).href;
  let page = 0;
  onProgress('Getting the text reader ready…');

  let worker;
  try {
    // 1 = the neural (LSTM) recogniser, the only one these files include.
    worker = await createWorker('eng', 1, {
      workerPath: `${base}worker.min.js`,
      corePath: base,
      langPath: base,
      workerBlobURL: false,
      logger: (m) => {
        if (m.status === 'recognizing text') onProgress(`Reading page ${page + 1} of ${pages.length}… ${Math.round(m.progress * 100)}%`);
      },
      errorHandler: () => undefined,
    });
  } catch (error) {
    throw new Error('The text reader could not be loaded. Check your internet connection and try again.', { cause: error });
  }

  const lines: ImportedLine[] = [];
  const warnings = ['This was read from a picture. Check names, numbers, email addresses and dates carefully.'];
  let confidence = 0;
  try {
    for (; page < pages.length; page++) {
      const canvas = pages[page]!;
      const { data } = await worker.recognize(canvas, {}, { blocks: true });
      confidence += data.confidence / pages.length;
      const found = (data.blocks ?? []).flatMap((block) => block.paragraphs.flatMap((paragraph) => paragraph.lines));
      const layout = layoutOcrPage(found, canvas.width);
      if (layout.columns > 1) warnings.push(TWO_COLUMNS);
      lines.push(...layout.lines);
    }
  } finally {
    await worker.terminate();
  }
  if (confidence < HARD_TO_READ) {
    warnings.push('Parts of the picture were hard to read. For better results, take the photo flat, in good light, filling the frame.');
  }
  return { format: 'image', lines, text: linesToText(lines), warnings: [...new Set(warnings)] };
}
