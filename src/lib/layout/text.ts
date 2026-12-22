/** Line breaking and glyph placement. */
import { isCombiningMark, type FaceKey, type FontBook } from '@/lib/fonts/book';
import type { SourceRef } from '@/lib/templates/document';
import type { DrawOp } from './types';

export interface TextStyle {
  face: FaceKey;
  size: number;
  color: string;
  tracking?: number;
}

export interface Segment {
  text: string;
  style: TextStyle;
  link?: string;
}

export interface Line {
  segments: Segment[];
  width: number;
}

const sameStyle = (a: Segment, b: Segment) =>
  a.link === b.link &&
  a.style.face === b.style.face &&
  a.style.size === b.style.size &&
  a.style.color === b.style.color &&
  (a.style.tracking ?? 0) === (b.style.tracking ?? 0);

export function segmentWidth(book: FontBook, s: Segment): number {
  return book.width(s.style.face, s.text, s.style.size, s.style.tracking ?? 0);
}

/** Greedy word wrapping across styled segments. Words longer than a line are split. */
export function wrap(book: FontBook, segments: Segment[], maxWidth: number): Line[] {
  const lines: Line[] = [];
  let current: Segment[] = [];
  let width = 0;

  const flush = () => {
    if (current.length) lines.push({ segments: current, width });
    current = [];
    width = 0;
  };
  const append = (seg: Segment) => {
    const last = current[current.length - 1];
    if (last && sameStyle(last, seg)) last.text += seg.text;
    else current.push({ ...seg });
    width += segmentWidth(book, seg);
  };

  let pendingSpace: Segment | null = null;
  for (const segment of segments) {
    for (const token of segment.text.split(/( +)/)) {
      if (!token) continue;
      const piece: Segment = { text: token, style: segment.style, link: segment.link };
      if (/^ +$/.test(token)) {
        if (current.length) pendingSpace = piece;
        continue;
      }
      const w = segmentWidth(book, piece);
      const spaceW = pendingSpace ? segmentWidth(book, pendingSpace) : 0;
      if (current.length && width + spaceW + w > maxWidth) {
        flush();
        pendingSpace = null;
      }
      if (pendingSpace) {
        append(pendingSpace);
        pendingSpace = null;
      }
      if (w <= maxWidth - width + 0.01) {
        append(piece);
        continue;
      }
      // Very long token (usually a URL): break it between characters.
      let chunk = '';
      for (const ch of token) {
        const next = chunk + ch;
        if (width + segmentWidth(book, { ...piece, text: next }) > maxWidth && chunk) {
          append({ ...piece, text: chunk });
          flush();
          chunk = ch;
        } else chunk = next;
      }
      if (chunk) append({ ...piece, text: chunk });
    }
  }
  flush();
  return lines;
}

interface BaseGlyph {
  centerX: number;
  /** highest and lowest ink relative to the baseline, in points (positive = up) */
  top: number;
  bottom: number;
}

/**
 * Emits draw operations for a string at (x, baseline). Handles fallback fonts and
 * positions combining marks (e.g. Yoruba tone marks) over/under their base letter.
 * Returns the x position after the string.
 */
export function emitText(
  book: FontBook,
  ops: DrawOp[],
  x: number,
  baseline: number,
  text: string,
  style: TextStyle,
  link?: string,
  ref?: SourceRef,
): number {
  const tracking = style.tracking ?? 0;
  let pen = x;
  let base: BaseGlyph | null = null;

  for (const run of book.runs(style.face, text)) {
    const { font } = run.face;
    const scale = style.size / font.unitsPerEm;
    let buffer = '';
    let bufferX = pen;
    const flush = () => {
      if (!buffer) return;
      ops.push({
        type: 'text',
        x: bufferX,
        y: baseline,
        text: buffer,
        face: run.face.key,
        size: style.size,
        color: style.color,
        tracking,
        width: pen - bufferX - tracking,
        link,
        ref,
      });
      buffer = '';
    };

    for (const ch of run.text) {
      const cp = ch.codePointAt(0)!;
      const gid = font.glyphId(cp);
      const box = gid ? font.box(gid) : null;

      if (isCombiningMark(cp) && base && box) {
        flush();
        const upm = font.unitsPerEm;
        const markTop = box.yMax * scale;
        const markBottom = box.yMin * scale;
        let lift = 0;
        if (box.yMax <= upm * 0.05) {
          if (markTop > base.bottom) lift = base.bottom - markTop - 0.04 * style.size;
          base.bottom = markBottom + lift;
        } else {
          const gap = 0.05 * style.size;
          if (markBottom < base.top + gap) lift = base.top + gap - markBottom;
          base.top = markTop + lift;
        }
        ops.push({
          type: 'text',
          x: base.centerX - ((box.xMin + box.xMax) / 2) * scale,
          y: baseline - lift,
          text: ch,
          face: run.face.key,
          size: style.size,
          color: style.color,
          tracking: 0,
          width: 0,
          ref,
          mark: true,
        });
        continue;
      }

      if (!buffer) bufferX = pen;
      buffer += ch;
      const advance = font.advance(gid) * scale;
      base = {
        centerX: box ? pen + ((box.xMin + box.xMax) / 2) * scale : pen + advance / 2,
        top: (box?.yMax ?? font.xHeight) * scale,
        bottom: Math.min(0, (box?.yMin ?? 0) * scale),
      };
      pen += advance + tracking;
    }
    flush();
  }
  return pen - (text ? tracking : 0);
}
