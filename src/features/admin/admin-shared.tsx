/** Small shared pieces of the owner console: stat tiles, day charts, date labels. */

import { type ReactNode } from 'react';
import { Card } from '@/components/ui/card';
import { type AdminDayCount } from '@/lib/admin/stats';
export const dayLabel = (day: string) => {
  const d = new Date(`${day}T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? day : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
};

export function AdminStat({ label, value, hint, icon }: { label: string; value: number; hint: string; icon?: ReactNode }) {
  return (
    <Card className="p-4">
      <div className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-muted-foreground">
        {icon}
        {label}
      </div>
      <div className="mt-1 text-3xl font-semibold tabular-nums">{value.toLocaleString()}</div>
      <div className="mt-0.5 text-xs text-muted-foreground">{hint}</div>
    </Card>
  );
}

export function TrendCard({ title, days }: { title: string; days: AdminDayCount[] | undefined }) {
  return (
    <Card className="min-w-0 p-4 sm:p-5">
      <h2 className="font-semibold">{title}</h2>
      {days ? (
        <DayCountChart days={days} label={title} />
      ) : (
        <p className="mt-3 text-sm text-muted-foreground">
          Run migration <code className="rounded bg-muted px-1 py-0.5 text-xs">20261229000000_admin_trends.sql</code> to
          enable this chart.
        </p>
      )}
    </Card>
  );
}

export function DayCountChart({ days, label }: { days: AdminDayCount[]; label: string }) {
  const max = Math.max(1, ...days.map((d) => d.count));
  return (
    <div className="mt-4">
      <div className="flex h-24 items-end gap-0.5 sm:h-28 sm:gap-1" role="img" aria-label={`${label}: per day for the last ${days.length} days`}>
        {days.map((d) => (
          <div key={d.day} className="flex flex-1 flex-col items-center justify-end gap-1" title={`${dayLabel(d.day)}: ${d.count}`}>
            <span className="text-[10px] leading-none text-muted-foreground">{d.count > 0 ? d.count : ''}</span>
            <div
              className="w-full rounded-t-sm bg-brand-500/80"
              style={{ height: `${Math.max(3, (d.count / max) * 84)}px` }}
            />
          </div>
        ))}
      </div>
      <div className="mt-1 flex gap-0.5 text-[10px] text-muted-foreground sm:gap-1">
        {days.map((d, i) => (
          <span key={d.day} className="flex-1 text-center">
            {i === 0 || i === days.length - 1 ? dayLabel(d.day) : ''}
          </span>
        ))}
      </div>
    </div>
  );
}

export const fmtDate = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : '—';

export const fmtDateTime = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
