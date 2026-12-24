import { X } from 'lucide-react';
import { useId, useState, type ClipboardEvent, type KeyboardEvent } from 'react';
import { splitList } from '@/lib/import/parse';

/** Chip list editor: type and press Enter or comma; paste a comma-separated list. */
export function TagInput({
  label,
  values,
  onChange,
  placeholder,
}: {
  label: string;
  values: string[];
  onChange: (values: string[]) => void;
  placeholder?: string;
}) {
  const [draft, setDraft] = useState('');
  const id = useId();

  const add = (items: string[]) => {
    const existing = new Set(values.map((v) => v.toLowerCase()));
    const fresh = items.map((s) => s.trim()).filter((s) => s && !existing.has(s.toLowerCase()));
    if (fresh.length) onChange([...values, ...new Set(fresh)]);
    setDraft('');
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter' || event.key === ',') {
      event.preventDefault();
      if (draft.trim()) add([draft]);
    } else if (event.key === 'Backspace' && !draft && values.length) {
      onChange(values.slice(0, -1));
    }
  };

  const onPaste = (event: ClipboardEvent<HTMLInputElement>) => {
    const text = event.clipboardData.getData('text');
    if (!/[,;\n]/.test(text)) return;
    event.preventDefault();
    add(splitList(text.replace(/\n/g, ',')));
  };

  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="text-[13px] font-medium text-slate-700">
        {label}
      </label>
      <div className="flex min-h-9 flex-wrap items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2 py-1.5 shadow-xs focus-within:border-brand-500 focus-within:ring-3 focus-within:ring-brand-500/15">
        {values.map((value, i) => (
          <span key={`${value}-${i}`} className="inline-flex max-w-full items-center gap-1 rounded-md bg-slate-100 py-0.5 pr-1 pl-2 text-[13px] break-words text-slate-800">
            {value}
            <button
              type="button"
              onClick={() => onChange(values.filter((_, j) => j !== i))}
              className="rounded p-0.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700"
              aria-label={`Remove ${value}`}
            >
              <X className="size-3" />
            </button>
          </span>
        ))}
        <input
          id={id}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={onKeyDown}
          onPaste={onPaste}
          onBlur={() => draft.trim() && add([draft])}
          placeholder={values.length ? '' : placeholder}
          className="min-w-24 flex-1 bg-transparent px-1 text-base outline-none placeholder:text-slate-400 sm:text-sm"
        />
      </div>
    </div>
  );
}
