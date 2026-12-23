/** Proofreads a resume's lines with AI and returns the changes worth showing. */
import type { TextField } from '@/lib/writing/review';
import { factCheck, hasConcerns } from './guard';
import { MAX_PROOFREAD_LINE } from './prompts';
import type { Fetcher } from './providers';
import type { ActiveProvider } from './settings';
import { proofreadBatch, proofreadTask, runTask } from './tasks';

export interface ProofSuggestion {
  key: string;
  where: string;
  before: string;
  after: string;
  reason: string;
  /** why this one needs a careful look, or '' */
  caution: string;
}

export interface ProofResult {
  suggestions: ProofSuggestion[];
  /** lines too long to send */
  skipped: number;
}

function caution(before: string, after: string): string {
  const check = factCheck(before, after);
  if (hasConcerns(check)) return `Adds something that wasn’t there: ${[...check.newNumbers, ...check.newTerms].join(', ')}.`;
  if (after.length < before.length * 0.6) return 'Removes a lot of text.';
  return '';
}

export async function proofreadFields(active: ActiveProvider, fields: TextField[], signal?: AbortSignal, fetcher?: Fetcher): Promise<ProofResult> {
  const usable = fields.filter((f) => f.text.length <= MAX_PROOFREAD_LINE);
  const suggestions = new Map<string, ProofSuggestion>();
  for (let start = 0; start < usable.length; ) {
    const batch = proofreadBatch(usable.slice(start).map((f) => f.text));
    const { data } = await runTask(active, proofreadTask(batch), signal, fetcher);
    for (const correction of data.corrections) {
      const field = usable[start + correction.index];
      const after = correction.text.trim();
      if (!field || !after || after === field.text.trim()) continue;
      suggestions.set(field.key, {
        key: field.key,
        where: field.where,
        before: field.text,
        after,
        reason: correction.reason.trim(),
        caution: caution(field.text, after),
      });
    }
    start += batch.length;
  }
  // In the order the lines appear on the resume.
  return { suggestions: usable.flatMap((f) => suggestions.get(f.key) ?? []), skipped: fields.length - usable.length };
}
