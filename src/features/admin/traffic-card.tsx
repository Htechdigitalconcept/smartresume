/** Recorded app traffic card: totals, 30-day charts, top areas and the daily record. */

import { Activity, Download } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { buildTrafficCsv, type AdminStats } from '@/lib/admin/stats';
import { TRAFFIC_AREA_LABELS } from '@/lib/analytics/traffic';
import { DayCountChart, dayLabel } from './admin-shared';
/**
 * Recorded app traffic: anonymous daily visitors and page views (bucketed by
 * app area), with the last 30 days as charts and the last 14 days as a table.
 * Hidden behind a migration hint until the traffic migration has run.
 */
export function TrafficCard({ stats }: { stats: AdminStats }) {
  const traffic = stats.traffic;
  const days = stats.traffic_30d ?? [];
  const topAreas = stats.top_areas_30d ?? [];
  const maxViews = Math.max(1, ...topAreas.map((a) => a.views));

  const installsByDay = new Map((stats.installs_14d ?? []).map((d) => [d.day, d.count]));
  const signupsByDay = new Map((stats.signups_14d ?? []).map((d) => [d.day, d.count]));
  const recordRows = [...days].slice(-14).reverse();

  const downloadCsv = () => {
    const blob = new Blob([buildTrafficCsv(days)], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'smartresume-traffic-30d.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  const miniStats: { label: string; value: number; hint: string }[] = traffic
    ? [
        { label: 'Visitors today', value: traffic.visitors_today, hint: `${traffic.visitors_7d} in 7 days` },
        { label: 'Page views today', value: traffic.views_today, hint: `${traffic.views_7d} in 7 days` },
        { label: 'Visitors (30d)', value: traffic.visitors_30d, hint: 'unique installs' },
        { label: 'Page views (30d)', value: traffic.views_30d, hint: 'across all areas' },
      ]
    : [];

  return (
    <Card className="mt-6 p-4 sm:p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 font-semibold">
          <Activity className="h-4 w-4 text-muted-foreground" /> App traffic
        </h2>
        {traffic ? (
          <Button variant="outline" size="sm" onClick={downloadCsv}>
            <Download className="h-3.5 w-3.5" /> CSV
          </Button>
        ) : null}
      </div>
      <p className="mt-1 text-sm text-muted-foreground">
        Anonymous visits counted against the install ID — visitors per day and page views per area of the
        app. No URLs, no document content, and this console itself is excluded.
      </p>
      {!traffic ? (
        <p className="mt-3 text-sm text-muted-foreground">
          Run migration <code className="rounded bg-muted px-1 py-0.5 text-xs">20261233000000_traffic.sql</code> to
          start recording traffic. Counts begin from the first visit after it runs.
        </p>
      ) : (
        <>
          <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
            {miniStats.map((s) => (
              <div key={s.label} className="rounded-lg bg-muted/50 p-3">
                <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{s.label}</div>
                <div className="mt-0.5 text-2xl font-semibold tabular-nums">{s.value.toLocaleString()}</div>
                <div className="text-xs text-muted-foreground">{s.hint}</div>
              </div>
            ))}
          </div>

          <div className="mt-6 grid gap-6 md:grid-cols-2">
            <div className="min-w-0">
              <h3 className="text-sm font-medium">Visitors by day — last 30 days</h3>
              <DayCountChart days={days.map((d) => ({ day: d.day, count: d.visitors }))} label="Visitors per day" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-medium">Page views by day — last 30 days</h3>
              <DayCountChart days={days.map((d) => ({ day: d.day, count: d.views }))} label="Page views per day" />
            </div>
          </div>

          <div className="mt-6 grid gap-6 lg:grid-cols-2">
            <div className="min-w-0">
              <h3 className="text-sm font-medium">Most visited areas — last 30 days</h3>
              {topAreas.length === 0 ? (
                <p className="mt-2 text-sm text-muted-foreground">No traffic recorded yet.</p>
              ) : (
                <ul className="mt-3 space-y-2 text-sm">
                  {topAreas.map((a) => (
                    <li key={a.area}>
                      <div className="flex items-center justify-between gap-3">
                        <span className="min-w-0 truncate">{TRAFFIC_AREA_LABELS[a.area] ?? a.area}</span>
                        <span className="shrink-0 text-muted-foreground">
                          {a.views.toLocaleString()} view{a.views === 1 ? '' : 's'}
                        </span>
                      </div>
                      <div className="mt-1 h-1.5 rounded-full bg-muted">
                        <div className="h-1.5 rounded-full bg-brand-500/80" style={{ width: `${Math.max(2, (a.views / maxViews) * 100)}%` }} />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-medium">Daily record — last 14 days</h3>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b text-left text-xs uppercase tracking-wide text-muted-foreground">
                      <th className="py-1.5 pr-2 font-medium sm:pr-3">Date</th>
                      <th className="py-1.5 pr-2 font-medium sm:pr-3">Visitors</th>
                      <th className="py-1.5 pr-2 font-medium sm:pr-3">Views</th>
                      <th className="hidden py-1.5 pr-3 font-medium sm:table-cell">New installs</th>
                      <th className="hidden py-1.5 font-medium sm:table-cell">New accounts</th>
                    </tr>
                  </thead>
                  <tbody>
                    {recordRows.map((d) => {
                      const installs = installsByDay.get(d.day) ?? 0;
                      const signups = signupsByDay.get(d.day) ?? 0;
                      return (
                        <tr key={d.day} className="border-b border-muted last:border-0">
                          <td className="py-1.5 pr-2 whitespace-nowrap sm:pr-3">
                            {dayLabel(d.day)}
                            {(installs > 0 || signups > 0) && (
                              <span className="block text-[11px] font-normal text-muted-foreground sm:hidden">
                                {installs > 0 && `+${installs} install${installs === 1 ? '' : 's'}`}
                                {installs > 0 && signups > 0 && ' · '}
                                {signups > 0 && `+${signups} account${signups === 1 ? '' : 's'}`}
                              </span>
                            )}
                          </td>
                          <td className="py-1.5 pr-2 tabular-nums sm:pr-3">{d.visitors}</td>
                          <td className="py-1.5 pr-2 tabular-nums sm:pr-3">{d.views}</td>
                          <td className="hidden py-1.5 pr-3 tabular-nums sm:table-cell">{installsByDay.get(d.day) ?? '—'}</td>
                          <td className="hidden py-1.5 tabular-nums sm:table-cell">{signupsByDay.get(d.day) ?? '—'}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </>
      )}
    </Card>
  );
}
