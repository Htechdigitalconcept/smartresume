/**
 * Lays out a DocumentModel into positioned draw operations, page by page.
 * The SVG preview and the PDF export both draw exactly these operations, so what
 * users see is what they download.
 */
import { loadFontBook, cleanText, type FaceKey, type FontBook } from '@/lib/fonts/book';
import type { AnyFontId, FontStyle } from '@/lib/fonts/catalog';
import type { DesignSettings } from '@/lib/model/schema';
import { documentText, type Block, type ContactItem, type DocumentModel, type SourceRef } from '@/lib/templates/document';
import { TEMPLATES, type TemplateDefinition } from '@/lib/templates/registry';
import { readableOnWhite, textOn, tint } from './color';
import { emitText, wrap, type Line, type Segment, type TextStyle } from './text';
import { mmToPt, PAPER_SIZES, type DrawOp, type LayoutPage, type LayoutResult } from './types';

interface Row {
  height: number;
  spaceBefore: number;
  keepWithNext?: boolean;
  render(top: number, ops: DrawOp[]): void;
}

interface Ctx {
  book: FontBook;
  design: DesignSettings;
  template: TemplateDefinition;
  left: number;
  width: number;
  pageWidth: number;
  size: number;
  colors: { ink: string; body: string; muted: string; accent: string; rule: string };
}

const face = (ctx: Ctx, style: FontStyle, family: AnyFontId = ctx.design.fontId): FaceKey => `${family}:${style}`;

const lineHeightFor = (ctx: Ctx, size: number) => size * ctx.design.lineHeight;
const baselineIn = (top: number, lineHeight: number, size: number) => top + (lineHeight - size) / 2 + size * 0.8;

function textRow(
  ctx: Ctx,
  line: Line,
  x: number,
  size: number,
  options: { spaceBefore?: number; keepWithNext?: boolean; ref?: SourceRef; lineHeight?: number } = {},
): Row {
  const lh = options.lineHeight ?? lineHeightFor(ctx, size);
  return {
    height: lh,
    spaceBefore: options.spaceBefore ?? 0,
    keepWithNext: options.keepWithNext,
    render(top, ops) {
      drawLine(ctx, ops, line, x, baselineIn(top, lh, size), options.ref);
    },
  };
}

function drawLine(ctx: Ctx, ops: DrawOp[], line: Line, x: number, baseline: number, ref?: SourceRef) {
  let pen = x;
  for (const segment of line.segments) {
    pen = emitText(ctx.book, ops, pen, baseline, segment.text, segment.style, segment.link, ref);
    pen += segment.style.tracking ?? 0;
  }
}

/** Keep the first two and last two lines of a paragraph together (no widows/orphans). */
const keepLine = (index: number, count: number) => count > 1 && (index === 0 || index === count - 2);

function paragraphRows(
  ctx: Ctx,
  segments: Segment[],
  x: number,
  width: number,
  size: number,
  options: { spaceBefore?: number; ref?: SourceRef; keepLastWithNext?: boolean } = {},
): Row[] {
  const lines = wrap(ctx.book, segments, width);
  return lines.map((line, i) =>
    textRow(ctx, line, x, size, {
      spaceBefore: i === 0 ? options.spaceBefore : 0,
      keepWithNext: keepLine(i, lines.length) || (options.keepLastWithNext && i === lines.length - 1),
      ref: options.ref,
    }),
  );
}

/** Lays out contact items so that no single item is broken across lines. */
function itemLines(ctx: Ctx, items: ContactItem[], style: TextStyle, separator: string, width: number): Line[] {
  const lines: Line[] = [];
  let segments: Segment[] = [];
  let used = 0;
  const sepWidth = ctx.book.width(style.face, separator, style.size);
  for (const item of items) {
    const text = cleanText(item.text);
    const w = ctx.book.width(style.face, text, style.size);
    if (segments.length && used + sepWidth + w > width) {
      lines.push({ segments, width: used });
      segments = [];
      used = 0;
    }
    if (segments.length) {
      segments.push({ text: separator, style });
      used += sepWidth;
    }
    if (w > width) {
      // A single oversized link: fall back to character wrapping.
      const wrapped = wrap(ctx.book, [{ text, style, link: item.href }], width);
      lines.push(...wrapped);
      segments = [];
      used = 0;
      continue;
    }
    segments.push({ text, style, link: item.href });
    used += w;
  }
  if (segments.length) lines.push({ segments, width: used });
  return lines;
}

// ───────────────────────────── Header ─────────────────────────────

interface HeaderResult {
  /** space used from the top of the first page */
  height: number;
  render(ops: DrawOp[]): void;
}

function header(ctx: Ctx, block: Extract<Block, { type: 'header' }>, margin: number): HeaderResult {
  const { header: style } = ctx.template.style;
  const band = style.variant === 'band';
  const bandColor = ctx.colors.accent;
  const onBand = textOn(bandColor);
  const ink = band ? onBand : style.nameColor === 'accent' ? ctx.colors.accent : ctx.colors.ink;
  const muted = band ? (onBand === '#ffffff' ? tint(bandColor, 0.85) : '#1f2937') : ctx.colors.muted;
  const headlineColor = band
    ? onBand
    : style.headlineColor === 'accent'
      ? ctx.colors.accent
      : style.headlineColor === 'muted'
        ? ctx.colors.muted
        : ctx.colors.ink;

  const s = ctx.size;
  const nameSize = s * style.nameScale;
  const parts: { line: Line; size: number; gapBefore: number }[] = [];

  const addWrapped = (text: string, st: TextStyle, gapBefore: number) => {
    wrap(ctx.book, [{ text: cleanText(text), style: st }], ctx.width).forEach((line, i) =>
      parts.push({ line, size: st.size, gapBefore: i === 0 ? gapBefore : 0 }),
    );
  };

  if (block.name) {
    addWrapped(
      style.nameUppercase ? block.name.toLocaleUpperCase() : block.name,
      { face: face(ctx, 'bold'), size: nameSize, color: ink, tracking: style.nameTracking * nameSize },
      0,
    );
  }
  if (block.headline) {
    addWrapped(block.headline, { face: face(ctx, 'regular'), size: s * 1.2, color: headlineColor }, s * 0.2);
  }
  const contactStyle: TextStyle = { face: face(ctx, 'regular'), size: s * 0.93, color: muted };
  itemLines(ctx, block.contacts, contactStyle, style.separator, ctx.width).forEach((line, i) =>
    parts.push({ line, size: contactStyle.size, gapBefore: i === 0 ? s * 0.45 : 0 }),
  );
  itemLines(ctx, block.details, { ...contactStyle, color: band ? muted : ctx.colors.body }, style.separator, ctx.width).forEach(
    (line, i) => parts.push({ line, size: contactStyle.size, gapBefore: i === 0 ? s * 0.15 : 0 }),
  );

  const contentHeight = parts.reduce((sum, p) => sum + p.gapBefore + p.size * (p.size > s * 1.5 ? 1.18 : 1.35), 0);
  const top = band ? margin * 0.85 : margin;
  const bandHeight = band ? top + contentHeight + margin * 0.6 : 0;
  const ruleGap = style.variant === 'rule' ? s * 0.6 : 0;
  // Breathing room before the first section heading (a rule or band already separates them).
  const trailing = s * (style.variant === 'plain' ? 1.4 : 0.95) * ctx.design.sectionSpacing;
  const height = (band ? bandHeight : top + contentHeight + ruleGap) + trailing;

  return {
    height,
    render(ops) {
      if (band) ops.push({ type: 'rect', x: 0, y: 0, w: ctx.pageWidth, h: bandHeight, color: bandColor });
      let y = top;
      for (const part of parts) {
        y += part.gapBefore;
        const lh = part.size * (part.size > s * 1.5 ? 1.18 : 1.35);
        const x = style.align === 'center' ? ctx.left + (ctx.width - part.line.width) / 2 : ctx.left;
        drawLine(ctx, ops, part.line, x, baselineIn(y, lh, part.size), { sectionId: 'profile' });
        y += lh;
      }
      if (style.variant === 'rule') {
        const ruleY = y + s * 0.35;
        ops.push({ type: 'line', x1: ctx.left, y1: ruleY, x2: ctx.left + ctx.width, y2: ruleY, width: 1.1, color: ctx.colors.accent });
      }
    },
  };
}

// ───────────────────────────── Section headings ─────────────────────────────

function headingRow(ctx: Ctx, block: Extract<Block, { type: 'heading' }>, spaceBefore: number): Row {
  const h = ctx.template.style.heading;
  const family = ctx.template.style.headingFontId ?? ctx.design.fontId;
  const size = ctx.size * h.scale;
  const tracking = h.tracking * size;
  const color = h.color === 'accent' ? ctx.colors.accent : ctx.colors.ink;
  const style: TextStyle = { face: face(ctx, 'bold', family), size, color, tracking };
  const text = cleanText(h.uppercase ? block.text.toLocaleUpperCase() : block.text);
  const textWidth = ctx.book.width(style.face, text, size, tracking);
  const lh = size * 1.3;
  const ref = { sectionId: block.sectionId };

  const extra: Record<TemplateDefinition['style']['heading']['variant'], number> = {
    rule: size * 0.35,
    tracked: size * 0.2,
    'centered-rules': size * 0.15,
    'short-rule': size * 0.45,
    'side-bar': size * 0.2,
    'mono-rule': size * 0.35,
    filled: size * 0.45,
  };
  const height = lh + extra[h.variant];

  return {
    height,
    spaceBefore,
    keepWithNext: true,
    render(top, ops) {
      const baseline = baselineIn(top, lh, size);
      const right = ctx.left + ctx.width;
      let x = ctx.left;
      switch (h.variant) {
        case 'centered-rules': {
          x = ctx.left + (ctx.width - textWidth) / 2;
          const mid = baseline - size * 0.32;
          const gap = size * 0.8;
          if (x - gap > ctx.left) {
            ops.push({ type: 'line', x1: ctx.left, y1: mid, x2: x - gap, y2: mid, width: 0.6, color: tint(color, 0.55) });
            ops.push({ type: 'line', x1: x + textWidth + gap, y1: mid, x2: right, y2: mid, width: 0.6, color: tint(color, 0.55) });
          }
          break;
        }
        case 'filled':
          ops.push({ type: 'rect', x: ctx.left, y: top, w: ctx.width, h: lh + size * 0.15, color: tint(ctx.colors.accent, 0.9) });
          x = ctx.left + size * 0.45;
          break;
        case 'side-bar':
          ops.push({ type: 'rect', x: ctx.left, y: baseline - size * 0.78, w: 3.5, h: size * 0.95, color: ctx.colors.accent });
          x = ctx.left + 9;
          break;
      }
      emitText(ctx.book, ops, x, h.variant === 'filled' ? baseline + size * 0.07 : baseline, text, style, undefined, ref);
      if (h.variant === 'rule' || h.variant === 'mono-rule') {
        const y = top + lh + size * 0.08;
        ops.push({ type: 'line', x1: ctx.left, y1: y, x2: right, y2: y, width: h.variant === 'rule' ? 0.7 : 0.5, color: tint(ctx.colors.accent, 0.6) });
      } else if (h.variant === 'short-rule') {
        ops.push({ type: 'rect', x: ctx.left, y: top + lh + size * 0.05, w: 28, h: 2, color: ctx.colors.accent });
      }
    },
  };
}

// ───────────────────────────── Body blocks ─────────────────────────────

/** Two-sided row: wrapped left text with a right-aligned note on its first line. */
function splitRows(
  ctx: Ctx,
  left: Segment[],
  right: Segment | null,
  size: number,
  options: { spaceBefore?: number; ref?: SourceRef; keepWithNext?: boolean },
): Row[] {
  const rightWidth = right ? ctx.book.width(right.style.face, right.text, right.style.size) : 0;
  const leftWidth = rightWidth ? Math.max(ctx.width * 0.35, ctx.width - rightWidth - 12) : ctx.width;
  const lines = left.length ? wrap(ctx.book, left, leftWidth) : [{ segments: [], width: 0 }];
  if (!left.length && !right) return [];
  const lh = lineHeightFor(ctx, size);
  return lines.map((line, i) => ({
    height: lh,
    spaceBefore: i === 0 ? (options.spaceBefore ?? 0) : 0,
    keepWithNext: options.keepWithNext || i < lines.length - 1,
    render(top, ops) {
      const baseline = baselineIn(top, lh, size);
      drawLine(ctx, ops, line, ctx.left, baseline, options.ref);
      if (i === 0 && right) {
        emitText(ctx.book, ops, ctx.left + ctx.width - rightWidth, baseline, right.text, right.style, right.link, options.ref);
      }
    },
  }));
}

function entryRows(
  ctx: Ctx,
  block: Extract<Block, { type: 'entry' }>,
  spaceBefore: number,
  continues: boolean,
): Row[] {
  const s = ctx.size;
  const ref = { sectionId: block.sectionId, itemId: block.itemId };
  const italic = ctx.template.style.entry.italicSubtitle;
  const titleSize = block.compact ? s : s * 1.04;
  const subSize = block.compact ? s * 0.93 : s * 0.98;
  const meta: TextStyle = { face: face(ctx, 'regular'), size: s * 0.92, color: ctx.colors.muted };
  const hasSubtitle = Boolean(block.subtitle || block.subtitleRight);

  const rows = splitRows(
    ctx,
    block.title ? [{ text: cleanText(block.title), style: { face: face(ctx, 'bold'), size: titleSize, color: ctx.colors.ink } }] : [],
    block.titleRight ? { text: cleanText(block.titleRight), style: meta } : null,
    titleSize,
    { spaceBefore, ref, keepWithNext: hasSubtitle || continues },
  );

  if (hasSubtitle) {
    const link = block.subtitleLink;
    const subStyle: TextStyle = {
      face: face(ctx, italic ? 'italic' : 'regular'),
      size: subSize,
      color: italic ? ctx.colors.body : ctx.colors.muted,
    };
    rows.push(
      ...splitRows(
        ctx,
        block.subtitle ? [{ text: cleanText(block.subtitle), style: subStyle }] : [],
        block.subtitleRight
          ? {
              text: cleanText(block.subtitleRight),
              style: link ? { ...meta, color: ctx.colors.accent } : meta,
              link: link?.href,
            }
          : null,
        subSize,
        { ref, keepWithNext: continues },
      ),
    );
  }
  return rows;
}

function bulletRows(ctx: Ctx, block: Extract<Block, { type: 'bullets' }>, firstSpace: number): Row[] {
  const s = ctx.size;
  const indent = s * 1.15;
  const glyph = ctx.template.style.bullet;
  const bodyStyle: TextStyle = { face: face(ctx, 'regular'), size: s, color: ctx.colors.body };
  const rows: Row[] = [];
  block.bullets.forEach((bullet, index) => {
    const ref = { sectionId: block.sectionId, itemId: block.itemId };
    const lines = wrap(ctx.book, [{ text: cleanText(bullet.text), style: bodyStyle }], ctx.width - indent - 2);
    lines.forEach((line, i) => {
      const lh = lineHeightFor(ctx, s);
      rows.push({
        height: lh,
        spaceBefore: i === 0 ? (index === 0 ? firstSpace : s * 0.14) : 0,
        keepWithNext: keepLine(i, lines.length),
        render(top, ops) {
          const baseline = baselineIn(top, lh, s);
          if (i === 0) {
            emitText(ctx.book, ops, ctx.left + 1.5, baseline, glyph, { ...bodyStyle, color: ctx.colors.accent }, undefined, ref);
          }
          drawLine(ctx, ops, line, ctx.left + indent, baseline, ref);
        },
      });
    });
  });
  return rows;
}

// ───────────────────────────── Page assembly ─────────────────────────────

function buildRows(ctx: Ctx, model: DocumentModel): Row[] {
  const s = ctx.size;
  const spacing = ctx.design.sectionSpacing;
  const rows: Row[] = [];
  let previous: Block['type'] | null = null;

  model.blocks.forEach((block, index) => {
    const next = model.blocks[index + 1];
    const afterHeading = previous === 'heading';
    switch (block.type) {
      case 'header':
        break;
      case 'heading':
        rows.push(headingRow(ctx, block, s * 1.15 * spacing));
        break;
      case 'paragraph': {
        const color = block.muted ? ctx.colors.muted : ctx.colors.body;
        const style: TextStyle = { face: face(ctx, block.italic ? 'italic' : 'regular'), size: s, color };
        const segments: Segment[] = [];
        const linkText = block.link?.text;
        const at = linkText ? block.text.lastIndexOf(linkText) : -1;
        if (at >= 0 && block.link) {
          segments.push({ text: cleanText(block.text.slice(0, at)), style });
          segments.push({ text: cleanText(linkText!), style: { ...style, color: ctx.colors.accent }, link: block.link.href });
          segments.push({ text: cleanText(block.text.slice(at + linkText!.length)), style });
        } else segments.push({ text: cleanText(block.text), style });
        const space = block.spaceAfter !== undefined && previous === 'paragraph' ? 0 : afterHeading ? s * 0.45 : s * 0.3;
        const ref = { sectionId: block.sectionId, itemId: block.itemId };
        const paragraph = paragraphRows(ctx, segments, ctx.left, ctx.width, s, { spaceBefore: previous ? space : 0, ref });
        rows.push(...paragraph);
        if (block.spaceAfter) rows.push({ height: block.spaceAfter * s, spaceBefore: 0, render: () => {} });
        break;
      }
      case 'labeled': {
        const base: TextStyle = { face: face(ctx, 'regular'), size: s, color: ctx.colors.body };
        const bold: TextStyle = { ...base, face: face(ctx, 'bold'), color: ctx.colors.ink };
        rows.push(
          ...paragraphRows(
            ctx,
            [
              { text: cleanText(`${block.label}: `), style: bold },
              { text: cleanText(block.text), style: base },
            ],
            ctx.left,
            ctx.width,
            s,
            { spaceBefore: afterHeading ? s * 0.45 : s * 0.15, ref: { sectionId: block.sectionId, itemId: block.itemId } },
          ),
        );
        break;
      }
      case 'entry': {
        const continues = Boolean(
          next && (next.type === 'bullets' || next.type === 'paragraph') && next.itemId === block.itemId,
        );
        const gap = block.compact ? s * 0.3 : s * 0.65 * spacing;
        rows.push(...entryRows(ctx, block, afterHeading ? s * 0.45 : gap, continues));
        break;
      }
      case 'bullets':
        rows.push(...bulletRows(ctx, block, afterHeading ? s * 0.45 : s * 0.25));
        break;
    }
    previous = block.type;
  });
  return rows;
}

function paginate(rows: Row[], firstTop: number, top: number, bottom: number): DrawOp[][] {
  const pages: DrawOp[][] = [[]];
  let y = firstTop;
  let pageTop = firstTop;
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i]!;
    let space = y <= pageTop ? 0 : row.spaceBefore;
    // Height of this row plus everything it must stay with.
    let group = space + row.height;
    for (let j = i; rows[j]!.keepWithNext && j + 1 < rows.length; j++) {
      group += rows[j + 1]!.spaceBefore + rows[j + 1]!.height;
    }
    const groupFitsOnFreshPage = group - space <= bottom - top;
    const overflow = y + space + row.height > bottom;
    const splitsGroup = y + group > bottom && groupFitsOnFreshPage;
    if (y > pageTop && (overflow || splitsGroup)) {
      pages.push([]);
      y = top;
      pageTop = top;
      space = 0;
    }
    row.render(y + space, pages[pages.length - 1]!);
    y += space + row.height;
  }
  return pages;
}

export interface LayoutOptions {
  /** pre-loaded fonts; loaded automatically when omitted */
  book?: FontBook;
}

export async function layoutDocument(
  model: DocumentModel,
  design: DesignSettings,
  options: LayoutOptions = {},
): Promise<LayoutResult> {
  const template = TEMPLATES[design.templateId];
  const families: AnyFontId[] = [design.fontId];
  if (template.style.headingFontId) families.push(template.style.headingFontId);
  const book = options.book ?? (await loadFontBook(families, documentText(model)));
  return layoutWithBook(model, design, book);
}

export function layoutWithBook(model: DocumentModel, design: DesignSettings, book: FontBook): LayoutResult {
  book.missing.clear();
  const template = TEMPLATES[design.templateId];
  const paper = PAPER_SIZES[design.paperSize];
  const margin = mmToPt(design.marginMm);
  const accent = readableOnWhite(design.accentColor, 3.6);
  const ctx: Ctx = {
    book,
    design,
    template,
    left: margin,
    width: paper.width - margin * 2,
    pageWidth: paper.width,
    size: design.fontSize,
    colors: { ink: '#111827', body: '#1f2937', muted: '#4b5563', accent, rule: '#d1d5db' },
  };

  const headerBlock = model.blocks.find((b): b is Extract<Block, { type: 'header' }> => b.type === 'header');
  const head = headerBlock ? header(ctx, headerBlock, margin) : { height: margin, render: () => {} };
  const rows = buildRows(ctx, model);
  const pages = paginate(rows, head.height, margin, paper.height - margin);
  const firstPage: DrawOp[] = [];
  head.render(firstPage);
  pages[0] = [...firstPage, ...pages[0]!];

  return {
    pageWidth: paper.width,
    pageHeight: paper.height,
    pages: pages.map((ops): LayoutPage => ({ ops })),
    missingGlyphs: [...book.missing],
  };
}
