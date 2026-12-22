/**
 * Minimal TrueType reader: just what the layout engine needs — character coverage,
 * advance widths, vertical metrics and glyph bounding boxes (to position combining marks,
 * which PDF text drawing does not do for us).
 */

export interface GlyphBox {
  xMin: number;
  yMin: number;
  xMax: number;
  yMax: number;
}

export interface TrueTypeFont {
  unitsPerEm: number;
  ascender: number;
  descender: number;
  capHeight: number;
  xHeight: number;
  /** 0 when the font has no glyph for the code point */
  glyphId(codePoint: number): number;
  advance(glyphId: number): number;
  box(glyphId: number): GlyphBox | null;
}

export function parseTrueType(data: Uint8Array): TrueTypeFont {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const tag = (o: number) => String.fromCharCode(data[o]!, data[o + 1]!, data[o + 2]!, data[o + 3]!);

  const tables = new Map<string, { offset: number; length: number }>();
  const numTables = view.getUint16(4);
  for (let i = 0; i < numTables; i++) {
    const rec = 12 + i * 16;
    tables.set(tag(rec), { offset: view.getUint32(rec + 8), length: view.getUint32(rec + 12) });
  }
  const table = (name: string) => {
    const t = tables.get(name);
    if (!t) throw new Error(`Font is missing the ${name} table`);
    return t.offset;
  };

  const head = table('head');
  const unitsPerEm = view.getUint16(head + 18);
  const longLoca = view.getInt16(head + 50) === 1;
  const hhea = table('hhea');
  const ascender = view.getInt16(hhea + 4);
  const descender = view.getInt16(hhea + 6);
  const numberOfHMetrics = view.getUint16(hhea + 34);
  const numGlyphs = view.getUint16(table('maxp') + 4);
  const hmtx = table('hmtx');

  let capHeight = Math.round(unitsPerEm * 0.7);
  let xHeight = Math.round(unitsPerEm * 0.5);
  const os2 = tables.get('OS/2');
  if (os2 && view.getUint16(os2.offset) >= 2 && os2.length >= 90) {
    xHeight = view.getInt16(os2.offset + 86) || xHeight;
    capHeight = view.getInt16(os2.offset + 88) || capHeight;
  }

  const glyf = tables.get('glyf');
  const loca = tables.get('loca');
  const lookup = buildCmap(view, table('cmap'));
  const cache = new Map<number, number>();

  return {
    unitsPerEm,
    ascender,
    descender,
    capHeight,
    xHeight,
    glyphId(cp) {
      let g = cache.get(cp);
      if (g === undefined) {
        g = lookup(cp);
        if (g >= numGlyphs) g = 0;
        cache.set(cp, g);
      }
      return g;
    },
    advance(gid) {
      const index = Math.min(gid, numberOfHMetrics - 1);
      return view.getUint16(hmtx + index * 4);
    },
    box(gid) {
      if (!glyf || !loca || gid >= numGlyphs) return null;
      const at = (i: number) =>
        longLoca ? view.getUint32(loca.offset + i * 4) : view.getUint16(loca.offset + i * 2) * 2;
      const start = at(gid);
      const end = at(gid + 1);
      if (end <= start) return null;
      const o = glyf.offset + start;
      return {
        xMin: view.getInt16(o + 2),
        yMin: view.getInt16(o + 4),
        xMax: view.getInt16(o + 6),
        yMax: view.getInt16(o + 8),
      };
    },
  };
}

function buildCmap(view: DataView, cmap: number): (cp: number) => number {
  const count = view.getUint16(cmap + 2);
  let format4 = -1;
  let format12 = -1;
  for (let i = 0; i < count; i++) {
    const rec = cmap + 4 + i * 8;
    const platform = view.getUint16(rec);
    const offset = cmap + view.getUint32(rec + 4);
    const format = view.getUint16(offset);
    if (platform !== 0 && platform !== 3) continue;
    if (format === 12) format12 = offset;
    else if (format === 4 && format4 < 0) format4 = offset;
  }

  if (format12 >= 0) {
    const groups = view.getUint32(format12 + 12);
    return (cp) => {
      let lo = 0;
      let hi = groups - 1;
      while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        const g = format12 + 16 + mid * 12;
        const start = view.getUint32(g);
        const end = view.getUint32(g + 4);
        if (cp < start) hi = mid - 1;
        else if (cp > end) lo = mid + 1;
        else return view.getUint32(g + 8) + (cp - start);
      }
      return 0;
    };
  }

  if (format4 < 0) throw new Error('Font has no supported character map');
  const segCount = view.getUint16(format4 + 6) / 2;
  const endCodes = format4 + 14;
  const startCodes = endCodes + segCount * 2 + 2;
  const idDeltas = startCodes + segCount * 2;
  const idRangeOffsets = idDeltas + segCount * 2;
  return (cp) => {
    if (cp > 0xffff) return 0;
    for (let i = 0; i < segCount; i++) {
      const end = view.getUint16(endCodes + i * 2);
      if (cp > end) continue;
      const start = view.getUint16(startCodes + i * 2);
      if (cp < start) return 0;
      const delta = view.getInt16(idDeltas + i * 2);
      const rangeOffset = view.getUint16(idRangeOffsets + i * 2);
      if (rangeOffset === 0) return (cp + delta) & 0xffff;
      const addr = idRangeOffsets + i * 2 + rangeOffset + (cp - start) * 2;
      const gid = view.getUint16(addr);
      return gid === 0 ? 0 : (gid + delta) & 0xffff;
    }
    return 0;
  };
}
