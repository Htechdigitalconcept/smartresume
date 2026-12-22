import { extractDocxText } from './docx';
import { extractPdfText } from './pdf';
import { toLine, type ExtractedDocument, type ImportedLine } from './types';

export const MAX_IMPORT_BYTES = 10 * 1024 * 1024;

export function extractPlainText(raw: string): ExtractedDocument {
  const lines: ImportedLine[] = [];
  for (const rawLine of raw.replace(/^\ufeff/, '').split(/\r\n|\r|\n/)) {
    const line = toLine(rawLine.replace(/\t| {4,}/g, '\t'));
    if (!line.text) continue;
    const prev = lines.at(-1);
    // Rejoin hard-wrapped sentences ("… improved the\nprocess …").
    if (prev && line.kind === 'text' && /^\p{Ll}/u.test(line.text) && !/[.:!?]$/.test(prev.text) && prev.text.length > 50) {
      prev.text = `${prev.text} ${line.text}`;
    } else lines.push(line);
  }
  return { format: 'txt', lines, text: raw.trim(), warnings: [] };
}

function decodeText(bytes: Uint8Array): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes.subarray(2));
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes.subarray(2));
  const utf8 = new TextDecoder('utf-8').decode(bytes);
  // Fall back for legacy Windows-encoded files.
  return utf8.includes('\ufffd') ? new TextDecoder('windows-1252').decode(bytes) : utf8;
}

export async function extractFile(file: { name: string; size: number; arrayBuffer(): Promise<ArrayBuffer> }): Promise<ExtractedDocument> {
  if (file.size > MAX_IMPORT_BYTES) throw new Error('That file is larger than 10 MB. Resumes are usually well under 2 MB.');
  const extension = file.name.toLowerCase().split('.').pop() ?? '';
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  const isPdf = String.fromCharCode(...bytes.subarray(0, 5)) === '%PDF-';
  const isZip = bytes[0] === 0x50 && bytes[1] === 0x4b;

  if (isPdf) return extractPdfText({ data: bytes });
  if (extension === 'docx' || (isZip && extension !== 'txt')) return extractDocxText(buffer);
  if (extension === 'doc') throw new Error('Old Word .doc files are not supported. Open it in Word and save as .docx or PDF.');
  if (extension === 'txt' || extension === 'md' || extension === 'text') return extractPlainText(decodeText(bytes));
  throw new Error('Unsupported file type. Upload a PDF, DOCX or TXT file.');
}
