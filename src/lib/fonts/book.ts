/**
 * Loads fonts on demand and answers measurement questions for the layout engine.
 * The same font bytes are registered with the browser (preview) and jsPDF (export).
 */
import { FONT_FAMILIES, type AnyFontId, type FontStyle } from './catalog';
import { parseTrueType, type TrueTypeFont } from './ttf';

export type FaceKey = `${AnyFontId}:${FontStyle}`;

export interface LoadedFace {
  key: FaceKey;
  familyId: AnyFontId;
  style: FontStyle;
  data: Uint8Array;
  font: TrueTypeFont;
}

export type FontLoader = (familyId: AnyFontId, style: FontStyle, url: string) => Promise<Uint8Array>;

let fontLoader: FontLoader = async (_family, _style, url) => {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Could not load font (${response.status}). Check your connection and reload.`);
  return new Uint8Array(await response.arrayBuffer());
};

/** Tests (Node) provide a loader that reads from disk. */
export function setFontLoader(loader: FontLoader) {
  fontLoader = loader;
  faceCache.clear();
}

const faceCache = new Map<FaceKey, Promise<LoadedFace>>();

export function loadFace(familyId: AnyFontId, style: FontStyle): Promise<LoadedFace> {
  const key: FaceKey = `${familyId}:${style}`;
  let promise = faceCache.get(key);
  if (!promise) {
    promise = fontLoader(familyId, style, FONT_FAMILIES[familyId].files[style]).then((data) => ({
      key,
      familyId,
      style,
      data,
      font: parseTrueType(data),
    }));
    // Allow a retry after a failed download.
    promise.catch(() => faceCache.delete(key));
    faceCache.set(key, promise);
  }
  return promise;
}

export const isCombiningMark = (cp: number) =>
  (cp >= 0x0300 && cp <= 0x036f) ||
  (cp >= 0x1ab0 && cp <= 0x1aff) ||
  (cp >= 0x1dc0 && cp <= 0x1dff) ||
  (cp >= 0x20d0 && cp <= 0x20ff) ||
  (cp >= 0xfe20 && cp <= 0xfe2f);

/** Normalises text before measuring: composed characters, no control/zero-width characters. */
export function cleanText(value: string): string {
  return value
    .normalize('NFC')
    .replace(/[\t\u00a0]/g, ' ')
    // eslint-disable-next-line no-control-regex -- stripping control characters is the point
    .replace(/[\u0000-\u0009\u000b-\u001f\u007f\u200b-\u200f\u2028\u2029\u2060\ufeff]/g, '');
}

export class FontBook {
  private faces = new Map<FaceKey, LoadedFace>();
  readonly missing = new Set<string>();

  add(face: LoadedFace) {
    this.faces.set(face.key, face);
  }

  face(key: FaceKey): LoadedFace {
    const face = this.faces.get(key);
    if (!face) throw new Error(`Font face not loaded: ${key}`);
    return face;
  }

  loadedFaces(): LoadedFace[] {
    return [...this.faces.values()];
  }

  /** Picks the face that can draw a code point: the requested one, else the family fallback. */
  faceFor(key: FaceKey, cp: number): LoadedFace {
    const primary = this.face(key);
    if (cp === 32 || primary.font.glyphId(cp)) return primary;
    const fallbackId = FONT_FAMILIES[primary.familyId].fallback;
    if (fallbackId) {
      const fallback = this.faces.get(`${fallbackId}:${primary.style}`);
      if (fallback && fallback.font.glyphId(cp)) return fallback;
    }
    this.missing.add(String.fromCodePoint(cp));
    return primary;
  }

  /** Splits text into runs that can each be drawn with a single face. */
  runs(key: FaceKey, value: string): { face: LoadedFace; text: string }[] {
    const out: { face: LoadedFace; text: string }[] = [];
    for (const ch of value) {
      const cp = ch.codePointAt(0)!;
      const last = out[out.length - 1];
      // Keep combining marks in the same run as their base character whenever possible.
      const face = isCombiningMark(cp) && last && last.face.font.glyphId(cp) ? last.face : this.faceFor(key, cp);
      if (last && last.face === face) last.text += ch;
      else out.push({ face, text: ch });
    }
    return out;
  }

  /** Width in points. Combining marks occupy no horizontal space. */
  width(key: FaceKey, value: string, size: number, tracking = 0): number {
    let units = 0;
    let count = 0;
    for (const ch of value) {
      const cp = ch.codePointAt(0)!;
      if (isCombiningMark(cp)) continue;
      const face = this.faceFor(key, cp);
      units += (face.font.advance(face.font.glyphId(cp)) / face.font.unitsPerEm) * size;
      count++;
    }
    return units + (count > 1 ? tracking * (count - 1) : 0);
  }
}

const REQUIRED_STYLES: FontStyle[] = ['regular', 'bold', 'italic'];

/**
 * Loads the faces needed to render `sampleText` with the given families, adding the
 * fallback family only when some character is not covered.
 */
export async function loadFontBook(familyIds: AnyFontId[], sampleText: string): Promise<FontBook> {
  const book = new FontBook();
  const unique = [...new Set(familyIds)];
  const codePoints = new Set([...cleanText(sampleText)].map((c) => c.codePointAt(0)!).filter((c) => c > 32));

  const fallbacks = new Set<AnyFontId>();
  await Promise.all(
    unique.map(async (familyId) => {
      const faces = await Promise.all(REQUIRED_STYLES.map((style) => loadFace(familyId, style)));
      faces.forEach((f) => book.add(f));
      const regular = faces[0]!;
      const fallback = FONT_FAMILIES[familyId].fallback;
      if (fallback && [...codePoints].some((cp) => !regular.font.glyphId(cp))) fallbacks.add(fallback);
    }),
  );
  await Promise.all(
    [...fallbacks].map(async (familyId) => {
      const faces = await Promise.all(REQUIRED_STYLES.map((style) => loadFace(familyId, style)));
      faces.forEach((f) => book.add(f));
    }),
  );
  return book;
}
