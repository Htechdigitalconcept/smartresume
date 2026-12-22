/**
 * Draws layout operations into a real-text (selectable, ATS-readable) PDF with embedded,
 * subsetted fonts.
 */
import type { FontBook, FaceKey } from '@/lib/fonts/book';
import type { LayoutResult } from '@/lib/layout/types';

export interface PdfMeta {
  title: string;
  author?: string;
  subject?: string;
  keywords?: string;
}

const base64Cache = new WeakMap<Uint8Array, string>();

function toBase64(data: Uint8Array): string {
  let cached = base64Cache.get(data);
  if (!cached) {
    let binary = '';
    for (let i = 0; i < data.length; i += 0x8000) binary += String.fromCharCode(...data.subarray(i, i + 0x8000));
    cached = btoa(binary);
    base64Cache.set(data, cached);
  }
  return cached;
}

const fontName = (key: FaceKey) => key.replace(/[^a-z0-9]/gi, '_');

export async function renderPdf(layout: LayoutResult, book: FontBook, meta: PdfMeta): Promise<Uint8Array> {
  const { jsPDF } = await import('jspdf');
  const format: [number, number] = [layout.pageWidth, layout.pageHeight];
  const doc = new jsPDF({ unit: 'pt', format, compress: true, putOnlyUsedFonts: true });

  const registered = new Set<FaceKey>();
  const useFace = (key: FaceKey) => {
    const name = fontName(key);
    if (!registered.has(key)) {
      doc.addFileToVFS(`${name}.ttf`, toBase64(book.face(key).data));
      doc.addFont(`${name}.ttf`, name, 'normal');
      registered.add(key);
    }
    doc.setFont(name, 'normal');
  };

  layout.pages.forEach((page, index) => {
    if (index > 0) doc.addPage(format);
    for (const op of page.ops) {
      if (op.type === 'rect') {
        doc.setFillColor(op.color);
        doc.rect(op.x, op.y, op.w, op.h, 'F');
      } else if (op.type === 'line') {
        doc.setDrawColor(op.color);
        doc.setLineWidth(op.width);
        doc.line(op.x1, op.y1, op.x2, op.y2);
      } else {
        useFace(op.face);
        doc.setFontSize(op.size);
        doc.setTextColor(op.color);
        doc.text(op.text, op.x, op.y, op.tracking ? { charSpace: op.tracking } : undefined);
        if (op.link) doc.link(op.x, op.y - op.size * 0.8, op.width, op.size * 1.05, { url: op.link });
      }
    }
  });

  doc.setProperties({
    title: meta.title,
    author: meta.author ?? '',
    subject: meta.subject ?? 'Resume',
    keywords: meta.keywords ?? '',
    creator: 'SmartResume',
  });
  doc.setLanguage('en');

  return new Uint8Array(doc.output('arraybuffer'));
}
