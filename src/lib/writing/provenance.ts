/**
 * Provenance guard for suggested edits. AI (and grammar-rule) suggestions must
 * work from the user's own facts, never invent new ones. Figures are the
 * easiest thing to fabricate accidentally, so any suggestion that introduces
 * a number, percentage or amount that was not in the original is flagged for
 * verification — and any real figure a suggestion silently drops is noted too.
 */

const FIGURE = /(?:[₦$£€]\s*)?\d[\d,.]*\s*%?/g;

const figuresOf = (text: string): string[] =>
  (text.match(FIGURE) ?? []).map((f) => f.replace(/\s+/g, '').replace(/,$/, '')).filter((f) => /\d/.test(f));

const extraFigures = (from: string[], minus: string[]): string[] => {
  const available = new Map<string, number>();
  for (const f of minus) available.set(f, (available.get(f) ?? 0) + 1);
  const extra: string[] = [];
  for (const f of from) {
    const left = available.get(f) ?? 0;
    if (left > 0) available.set(f, left - 1);
    else if (!extra.includes(f)) extra.push(f);
  }
  return extra;
};

export interface FigureChanges {
  /** figures in the suggestion that the original never had */
  added: string[];
  /** figures in the original that the suggestion drops */
  removed: string[];
}

export function figureChanges(before: string, after: string): FigureChanges {
  const beforeFigures = figuresOf(before);
  const afterFigures = figuresOf(after);
  return {
    added: extraFigures(afterFigures, beforeFigures),
    removed: extraFigures(beforeFigures, afterFigures),
  };
}

/** One-line explanation for a diff, or null when the figures line up. */
export function provenanceNote(before: string, after: string): string | null {
  const { added, removed } = figureChanges(before, after);
  const parts: string[] = [];
  if (added.length) parts.push(`Adds new figure${added.length === 1 ? '' : 's'} (${added.slice(0, 3).join(', ')}) — only accept if true for you`);
  if (removed.length) parts.push(`removes figure${removed.length === 1 ? '' : 's'} (${removed.slice(0, 3).join(', ')})`);
  if (!parts.length) return null;
  const [first, ...rest] = parts;
  return rest.length ? `${first}; ${rest.join('; ')}` : first!;
}
