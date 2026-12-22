import { useId, useState } from 'react';
import { Input, Select } from '@/components/ui/form';
import { fromStored, monthNames, toStored } from '@/lib/model/dates';

/** Month + year picker that works in every browser; the month is optional. */
export function MonthYear({ label, value, onChange, disabled }: { label: string; value: string; onChange: (v: string) => void; disabled?: boolean }) {
  const parse = (v: string) => {
    const parsed = fromStored(v);
    return { value: v, month: parsed?.month ? String(parsed.month) : '', year: parsed ? String(parsed.year) : v };
  };
  const [state, setState] = useState(() => parse(value));
  // Re-sync when the stored value changes from outside (another item, a restore…).
  if (state.value !== value) setState(parse(value));
  const id = useId();

  const commit = (month: string, year: string) => {
    const valid = /^(19|20)\d{2}$/.test(year);
    const next = valid ? toStored({ year: Number(year), month: month ? Number(month) : undefined }) : '';
    setState({ value: next, month, year });
    if (next !== value) onChange(next);
  };

  return (
    <fieldset className="min-w-0 space-y-1.5" disabled={disabled}>
      <legend className="text-[13px] font-medium text-slate-700">{label}</legend>
      <div className="flex gap-1.5">
        <Select aria-label={`${label} month`} value={state.month} onChange={(e) => commit(e.target.value, state.year)} className="min-w-0 flex-1">
          <option value="">Month</option>
          {monthNames.map((name, i) => (
            <option key={name} value={i + 1}>
              {name.slice(0, 3)}
            </option>
          ))}
        </Select>
        <Input
          id={id}
          aria-label={`${label} year`}
          inputMode="numeric"
          maxLength={4}
          placeholder="Year"
          value={state.year}
          onChange={(e) => commit(state.month, e.target.value.replace(/\D/g, ''))}
          className="w-20"
        />
      </div>
    </fieldset>
  );
}
