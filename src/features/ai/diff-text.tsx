import { AlertTriangle } from 'lucide-react';
import { diffWords } from 'diff';
import { provenanceNote } from '@/lib/writing/provenance';

/** Word-level comparison between the current text and a suggestion, with a provenance warning when the suggestion invents or drops figures. */
export function DiffText({ before, after }: { before: string; after: string }) {
  const note = provenanceNote(before, after);
  return (
    <div>
      <p className="text-[13px] leading-relaxed text-slate-600">
        {diffWords(before, after).map((part, i) =>
          part.added ? (
            <ins key={i} className="rounded bg-emerald-100 px-0.5 text-emerald-900 no-underline">
              {part.value}
            </ins>
          ) : part.removed ? (
            <del key={i} className="rounded bg-rose-100 px-0.5 text-rose-700">
              {part.value}
            </del>
          ) : (
            <span key={i}>{part.value}</span>
          ),
        )}
      </p>
      {note && (
        <p className="mt-1.5 flex items-start gap-1.5 text-xs font-medium text-amber-800">
          <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-amber-500" aria-hidden />
          {note}
        </p>
      )}
    </div>
  );
}
