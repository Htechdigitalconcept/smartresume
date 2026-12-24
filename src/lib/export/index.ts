/** Export a resume (or any DocumentModel) to PDF, DOCX or plain text and download it. */
import { loadFontBook } from '@/lib/fonts/book';
import type { AnyFontId } from '@/lib/fonts/catalog';
import { layoutWithBook } from '@/lib/layout/engine';
import type { DesignSettings } from '@/lib/model/schema';
import { documentText, type DocumentModel } from '@/lib/templates/document';
import { TEMPLATES } from '@/lib/templates/registry';
import { renderDocx } from './docx';
import { renderPdf } from './pdf';
import { embedStructuredResume } from './structured-pdf';
import { renderText } from './text';

export type ExportFormat = 'pdf' | 'docx' | 'txt';

export const MIME: Record<ExportFormat, string> = {
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  txt: 'text/plain;charset=utf-8',
};

export async function loadDocumentFonts(model: DocumentModel, design: DesignSettings) {
  const families: AnyFontId[] = [design.fontId];
  const headingFont = TEMPLATES[design.templateId].style.headingFontId;
  if (headingFont) families.push(headingFont);
  return loadFontBook(families, documentText(model));
}

export async function exportDocument(
  model: DocumentModel,
  design: DesignSettings,
  format: ExportFormat,
): Promise<Uint8Array> {
  if (format === 'txt') return new TextEncoder().encode(renderText(model));
  if (format === 'docx') return renderDocx(model, design);
  const book = await loadDocumentFonts(model, design);
  const layout = layoutWithBook(model, design, book);
  const pdf = await renderPdf(layout, book, { title: model.title, author: model.author });
  // Every field, structured: the semantic document rides along inside the PDF.
  return embedStructuredResume(pdf, model);
}

/** "Jane Doe" + "Resume" → Jane_Doe_Resume.pdf (keeps non-ASCII letters) */
export function exportFileName(person: string, kind: string, format: ExportFormat): string {
  const slug = [person, kind]
    .join(' ')
    .normalize('NFC')
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, '_')
    .replace(/^_+|_+$/g, '');
  return `${slug || 'Resume'}.${format}`;
}

export function downloadBytes(bytes: Uint8Array, fileName: string, mime: string) {
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: mime }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
