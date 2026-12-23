/** Controls for reviewing suggested wording, shared by the writing assistant and tailoring. */
import { HelpCircle, ShieldAlert } from 'lucide-react';
import { useId } from 'react';
import { Textarea } from '@/components/ui/form';
import { hasConcerns, type FactCheck } from '@/lib/ai/guard';
import { plural } from '@/lib/utils';
import { DiffText } from './diff-text';
import type { BulletRow, SummaryOption } from './proposals';

export function Concerns({ check }: { check: FactCheck | null }) {
  if (!check || !hasConcerns(check)) return null;
  return (
    <p className="flex items-start gap-1.5 text-xs font-medium text-amber-700">
      <ShieldAlert className="mt-px size-3.5 shrink-0" aria-hidden />
      Not found in your resume: {[...check.newNumbers, ...check.newTerms].join(', ')}. Only keep these if they are true.
    </p>
  );
}

const safe = (check: FactCheck | null) => !check || !hasConcerns(check);

export interface SummaryDraft {
  drafts: string[];
  /** null keeps the current summary */
  choice: number | null;
}

/** With `optional`, nothing that failed the fact check is chosen for the user. */
export function draftSummary(options: SummaryOption[], optional = false): SummaryDraft {
  const first = options.findIndex((o) => safe(o.check));
  return { drafts: options.map((o) => o.text), choice: first >= 0 ? first : optional ? null : 0 };
}

export function SummaryReview({
  current,
  options,
  value,
  onChange,
  optional = false,
}: {
  current: string;
  options: SummaryOption[];
  value: SummaryDraft;
  onChange: (value: SummaryDraft) => void;
  /** offers keeping the current summary */
  optional?: boolean;
}) {
  const name = useId();
  const { drafts, choice } = value;
  const box = (on: boolean) => `block space-y-2 rounded-lg border p-3 ${on ? 'border-brand-500 bg-brand-50/40' : 'border-slate-200'}`;
  return (
    <fieldset className="space-y-3">
      <legend className="sr-only">Choose a summary</legend>
      {optional ? (
        <label className={box(choice === null)}>
          <span className="flex items-center gap-2 text-[13px] font-semibold text-slate-800">
            <input type="radio" name={name} checked={choice === null} onChange={() => onChange({ drafts, choice: null })} className="accent-brand-600" />
            {current.trim() ? 'Keep my current summary' : 'No summary'}
          </span>
          {current.trim() && <span className="block text-[13px] text-slate-600">{current}</span>}
        </label>
      ) : (
        current.trim() && (
          <div className="rounded-lg bg-slate-50 p-3">
            <p className="mb-1 text-xs font-semibold text-slate-500">Current</p>
            <p className="text-[13px] text-slate-600">{current}</p>
          </div>
        )
      )}
      {options.map((option, i) => (
        <label key={i} className={box(choice === i)}>
          <span className="flex items-center gap-2 text-[13px] font-semibold text-slate-800">
            <input type="radio" name={name} checked={choice === i} onChange={() => onChange({ drafts, choice: i })} className="accent-brand-600" />
            Option {i + 1}
            <span className="font-normal text-slate-400">{plural(drafts[i]!.trim().split(/\s+/).length, 'word')}</span>
          </span>
          <Textarea
            aria-label={`Option ${i + 1} text`}
            value={drafts[i]}
            onChange={(e) => onChange({ drafts: drafts.map((d, j) => (j === i ? e.target.value : d)), choice: i })}
            onFocus={() => choice !== i && onChange({ drafts, choice: i })}
          />
          <Concerns check={option.check} />
        </label>
      ))}
    </fieldset>
  );
}

export type BulletDraft = BulletRow & { use: boolean };

/** Suggestions that failed the fact check start unticked. */
export const draftBullets = (rows: BulletRow[]): BulletDraft[] => rows.map((r) => ({ ...r, use: r.text !== r.original && safe(r.check) }));

/** The accepted wording, by bullet id. */
export const acceptedBullets = (rows: BulletDraft[]) => new Map(rows.filter((r) => r.use && r.text.trim()).map((r) => [r.id, r.text.trim()]));

export function BulletReview({ rows, onChange }: { rows: BulletDraft[]; onChange: (rows: BulletDraft[]) => void }) {
  const patch = (index: number, value: Partial<BulletDraft>) => onChange(rows.map((r, i) => (i === index ? { ...r, ...value } : r)));
  return (
    <div className="space-y-3">
      {rows.map((row, i) => (
        <div key={row.id} className="space-y-2 rounded-lg border border-slate-200 p-3">
          <label className="flex items-center gap-2 text-[13px] font-semibold text-slate-800">
            <input type="checkbox" checked={row.use} onChange={(e) => patch(i, { use: e.target.checked })} className="size-4 accent-brand-600" />
            Apply to bullet {i + 1}
            {row.text === row.original && <span className="font-normal text-slate-400">· already clear</span>}
          </label>
          {row.text !== row.original && <DiffText before={row.original} after={row.text} />}
          <Textarea aria-label={`Suggested bullet ${i + 1}`} rows={2} value={row.text} onChange={(e) => patch(i, { text: e.target.value, use: true })} />
          {row.changes.length > 0 && <p className="text-xs text-slate-500">{row.changes.join(' · ')}</p>}
          <Concerns check={row.check} />
          {row.questions.map((q) => (
            <p key={q} className="flex items-start gap-1.5 text-xs text-sky-700">
              <HelpCircle className="mt-px size-3.5 shrink-0" aria-hidden />
              {q} Edit the line above to add it if you know.
            </p>
          ))}
        </div>
      ))}
    </div>
  );
}
