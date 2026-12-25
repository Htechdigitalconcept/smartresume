export interface ImportedLine {
  /** Tabs mark wide horizontal gaps (e.g. a right-aligned date). */
  text: string;
  kind: 'text' | 'bullet' | 'heading';
}

export interface ExtractedDocument {
  format: 'pdf' | 'docx' | 'txt' | 'image' | 'zip';
  lines: ImportedLine[];
  text: string;
  warnings: string[];
  /** a PDF with no selectable text: it has to be read from its pictures */
  scanned?: boolean;
}

export const BULLET_PATTERN = /^\s*(?:[•●▪■◦‣⁃∙○◆▶➤✓✔»›\uf0b7\uf0a7\uf076\uf0d8]|[-–*](?=\s)|>(?=\s))\s*/;

export function toLine(raw: string, kind: ImportedLine['kind'] = 'text'): ImportedLine {
  const stripped = raw.replace(BULLET_PATTERN, '');
  const isBullet = stripped.length !== raw.length;
  return { text: stripped.replace(/ {2,}/g, ' ').trim(), kind: isBullet ? 'bullet' : kind };
}

export const linesToText = (lines: ImportedLine[]) =>
  lines.map((l) => (l.kind === 'bullet' ? `• ${l.text}` : l.text).replace(/\t/g, '    ')).join('\n');
