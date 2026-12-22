import { diffWords } from 'diff';

/** Word-level comparison between the current text and a suggestion. */
export function DiffText({ before, after }: { before: string; after: string }) {
  return (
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
  );
}
