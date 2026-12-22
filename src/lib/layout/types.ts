import type { FaceKey } from '@/lib/fonts/book';
import type { SourceRef } from '@/lib/templates/document';

/** All coordinates are in PostScript points (1/72 inch), origin at the top-left of the page. */
export interface TextOp {
  type: 'text';
  x: number;
  /** baseline */
  y: number;
  text: string;
  face: FaceKey;
  size: number;
  color: string;
  tracking: number;
  width: number;
  link?: string;
  ref?: SourceRef;
  /** combining diacritic positioned by the layout engine */
  mark?: boolean;
}

export interface RectOp {
  type: 'rect';
  x: number;
  y: number;
  w: number;
  h: number;
  color: string;
}

export interface LineOp {
  type: 'line';
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  width: number;
  color: string;
}

export type DrawOp = TextOp | RectOp | LineOp;

export interface LayoutPage {
  ops: DrawOp[];
}

export interface LayoutResult {
  pageWidth: number;
  pageHeight: number;
  pages: LayoutPage[];
  /** characters none of the loaded fonts can draw */
  missingGlyphs: string[];
}

export const PAPER_SIZES = {
  a4: { width: 595.28, height: 841.89, label: 'A4' },
  letter: { width: 612, height: 792, label: 'US Letter' },
} as const;

export const mmToPt = (mm: number) => (mm * 72) / 25.4;
