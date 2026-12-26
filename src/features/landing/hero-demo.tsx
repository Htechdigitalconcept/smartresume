import { BriefcaseBusiness, Check, PencilLine, ScanSearch } from 'lucide-react';
import { useEffect, useState } from 'react';
import { cn } from '@/lib/utils';

/**
 * The hero "demo animation": the whole SmartResume loop in three short,
 * auto-cycling scenes (build → check → track), built from live-styled
 * elements instead of a recorded GIF — so it stays crisp at any size,
 * matches the real product, and never needs re-recording when the UI changes.
 * Pauses on hover/focus, honours prefers-reduced-motion, and the scene
 * buttons double as accessible controls. Scene visuals are decorative
 * (aria-hidden); the buttons name each stage.
 */

const SCENES = [
  { id: 'build', label: 'Build', icon: PencilLine },
  { id: 'check', label: 'Check', icon: ScanSearch },
  { id: 'track', label: 'Track', icon: BriefcaseBusiness },
] as const;

const delay = (ms: number) => ({ animationDelay: `${ms}ms` });

export function HeroDemo() {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const scene = SCENES[index]!.id;

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReducedMotion(query.matches);
    update();
    query.addEventListener?.('change', update);
    return () => query.removeEventListener?.('change', update);
  }, []);

  useEffect(() => {
    if (paused || reducedMotion) return;
    const timer = setInterval(() => setIndex((current) => (current + 1) % SCENES.length), 3200);
    return () => clearInterval(timer);
  }, [paused, reducedMotion, index]);

  return (
    <div
      className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-pop"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <div className="flex items-center gap-2 border-b border-slate-100 bg-slate-50 px-3.5 py-2.5">
        <span className="flex gap-1.5" aria-hidden>
          <span className="size-2.5 rounded-full bg-rose-400" />
          <span className="size-2.5 rounded-full bg-amber-400" />
          <span className="size-2.5 rounded-full bg-emerald-400" />
        </span>
        <span className="mx-auto rounded-md bg-white px-2.5 py-0.5 text-[11px] font-medium text-slate-500 shadow-card">
          smartresumes.vercel.app
        </span>
        <span className="flex items-center gap-1.5 text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
          <span className="size-1.5 animate-pulse rounded-full bg-emerald-500" aria-hidden /> Demo
        </span>
      </div>

      <div className={cn('relative h-[320px] sm:h-[340px]', paused && '[&_*]:[animation-play-state:paused]')} aria-hidden>
        {scene === 'build' && <BuildScene key={`build-${index}`} />}
        {scene === 'check' && <CheckScene key={`check-${index}`} />}
        {scene === 'track' && <TrackScene key={`track-${index}`} />}
      </div>

      <div className="flex items-center gap-1.5 border-t border-slate-100 bg-slate-50/70 px-3 py-2.5">
        {SCENES.map((item, itemIndex) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={itemIndex === index}
            onClick={() => setIndex(itemIndex)}
            className={cn(
              'flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors',
              itemIndex === index ? 'bg-brand-600 text-white' : 'text-slate-600 hover:bg-slate-200/70',
            )}
          >
            <item.icon className="size-3.5" aria-hidden /> {item.label}
          </button>
        ))}
        <div className="ml-auto hidden h-1 w-24 overflow-hidden rounded-full bg-slate-200 sm:block" aria-hidden>
          <div
            key={`progress-${index}`}
            className="h-full origin-left animate-hero-progress bg-brand-500"
            style={{ animationPlayState: paused || reducedMotion ? 'paused' : 'running' }}
          />
        </div>
      </div>
    </div>
  );
}

function BuildScene() {
  return (
    <div className="grid h-full grid-cols-1 gap-4 p-4 sm:grid-cols-[0.85fr_1.15fr] sm:p-5">
      <div className="hidden space-y-3 sm:block" aria-hidden>
        <div className="animate-hero-rise" style={delay(0)}>
          <div className="mb-1.5 h-2 w-14 rounded bg-slate-200" />
          <div className="flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] text-slate-600 shadow-card">
            Customer Operations Lead
            <span className="h-3.5 w-px animate-pulse bg-brand-600" />
          </div>
        </div>
        <div className="animate-hero-rise" style={delay(150)}>
          <div className="mb-1.5 h-2 w-20 rounded bg-slate-200" />
          <div className="flex h-8 items-center rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] text-slate-600 shadow-card">
            Cut resolution time by 68%
          </div>
        </div>
        <div className="animate-hero-rise" style={delay(300)}>
          <div className="mb-1.5 h-2 w-16 rounded bg-slate-200" />
          <div className="flex h-8 items-center rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] text-slate-600 shadow-card">
            Lead a team of 9 officers
          </div>
        </div>
        <div
          className="flex h-7 w-24 items-center justify-center rounded-md bg-brand-600 text-[10px] font-semibold text-white animate-hero-pop"
          style={delay(480)}
        >
          Add bullet
        </div>
      </div>

      <div className="relative" aria-hidden>
        <div className="h-full space-y-2 overflow-hidden rounded-lg border border-slate-200 bg-white p-3.5 shadow-card">
          <div className="animate-hero-rise text-[13px] font-bold text-slate-900" style={delay(0)}>
            Amara Okeke
          </div>
          <div className="h-1 w-10 rounded bg-brand-500 animate-hero-rise" style={delay(90)} />
          <p className="text-[10px] leading-snug text-slate-500 animate-hero-rise" style={delay(180)}>
            Operations lead with 8 years in fintech and retail. Faster issue resolution, happier customers.
          </p>
          <div className="pt-1 text-[8px] font-bold tracking-widest text-brand-700 animate-hero-rise" style={delay(280)}>
            WORK EXPERIENCE
          </div>
          {[
            'Lead a team of 9 officers handling 300 enquiries a day',
            'Cut resolution time from 26 hours to 9 hours',
            'Built weekly dashboards leadership uses for staffing',
          ].map((line, i) => (
            <p
              key={line}
              className={cn(
                'truncate text-[10px] text-slate-600 animate-hero-rise',
                i === 1 && '-mx-1 rounded bg-brand-50 px-1 font-medium text-brand-800',
              )}
              style={delay(360 + i * 170)}
            >
              • {line}
            </p>
          ))}
          <div className="flex flex-wrap gap-1 pt-1">
            {['Process improvement', 'Team leadership', 'Power BI'].map((skill, i) => (
              <span
                key={skill}
                className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[9px] font-medium text-slate-600 animate-hero-pop"
                style={delay(900 + i * 140)}
              >
                {skill}
              </span>
            ))}
          </div>
        </div>
        <div
          className="absolute -top-2 -right-1 flex items-center gap-1 rounded-full bg-emerald-600 py-1 pr-2.5 pl-1.5 text-[10px] font-semibold text-white shadow-pop animate-hero-pop sm:-right-2"
          style={delay(1250)}
        >
          <Check className="size-3.5" aria-hidden /> ATS-ready layout
        </div>
      </div>
    </div>
  );
}

function CheckScene() {
  const rows = [
    { text: 'Quantified achievements', detail: '6 bullets measured' },
    { text: 'Standard section headings', detail: 'Workday parses cleanly' },
    { text: 'Spelling & grammar', detail: 'All clear' },
    { text: 'PDF read-back', detail: 'Every word recovered' },
  ];
  return (
    <div className="flex h-full flex-col p-4 sm:p-5" aria-hidden>
      <div className="flex flex-1 items-center gap-4 sm:gap-6">
        <div className="relative shrink-0 animate-hero-pop" style={delay(0)}>
          <svg viewBox="0 0 100 100" className="size-24 -rotate-90 sm:size-28">
            <circle cx="50" cy="50" r="42" fill="none" stroke="#e2e8f0" strokeWidth="10" />
            <circle
              cx="50"
              cy="50"
              r="42"
              fill="none"
              stroke="#4f46e5"
              strokeWidth="10"
              strokeLinecap="round"
              pathLength={100}
              strokeDasharray={100}
              className="animate-hero-ring"
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-2xl font-bold text-slate-900">92</span>
            <span className="text-[8px] font-bold tracking-widest text-slate-400 uppercase">ATS readiness</span>
          </div>
        </div>
        <ul className="min-w-0 flex-1 space-y-2.5">
          {rows.map((row, i) => (
            <li key={row.text} className="flex items-center gap-2 animate-hero-rise" style={delay(250 + i * 220)}>
              <span className="rounded-full bg-emerald-50 p-1 text-emerald-600">
                <Check className="size-3.5" aria-hidden />
              </span>
              <span className="min-w-0">
                <span className="block truncate text-xs font-semibold text-slate-800">{row.text}</span>
                <span className="block truncate text-[10px] text-slate-400">{row.detail}</span>
              </span>
            </li>
          ))}
        </ul>
      </div>
      <div
        className="mt-3 flex flex-wrap items-center gap-1.5 rounded-lg border border-slate-100 bg-slate-50 px-2.5 py-2 text-[11px] text-slate-600 animate-hero-rise"
        style={delay(1150)}
      >
        <ScanSearch className="size-3.5 text-brand-600" aria-hidden />
        <span className="font-semibold text-slate-700">Parse Vision:</span>
        {['Workday', 'Greenhouse', 'Lever'].map((ats) => (
          <span key={ats} className="rounded-full border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] font-medium">
            {ats} ✓ extracted
          </span>
        ))}
      </div>
    </div>
  );
}

function TrackScene() {
  const columns: { label: string; dot: string; cards: { title: string; sub: string; badge?: string }[] }[] = [
    {
      label: 'Saved',
      dot: 'bg-slate-400',
      cards: [{ title: 'Content Writer', sub: 'Media Co · Remote' }],
    },
    {
      label: 'Applied',
      dot: 'bg-brand-500',
      cards: [{ title: 'Accountant', sub: 'Acme Ltd · Lagos' }],
    },
    {
      label: 'Interview',
      dot: 'bg-amber-500',
      cards: [{ title: 'Data Analyst', sub: 'Fintech · Hybrid' }],
    },
  ];
  return (
    <div className="grid h-full grid-cols-3 gap-3 p-4 sm:p-5" aria-hidden>
      {columns.map((column, columnIndex) => (
        <div key={column.label} className="min-w-0 rounded-xl border border-slate-100 bg-slate-50 p-2">
          <div className="mb-2 flex items-center gap-1.5 px-0.5">
            <span className={cn('size-2 rounded-full', column.dot)} />
            <span className="truncate text-[10px] font-bold tracking-wide text-slate-600 uppercase">{column.label}</span>
          </div>
          <div className="space-y-2">
            {columnIndex === 0 && (
              <div className="relative z-10 rounded-lg border border-brand-200 bg-white p-2 shadow-pop animate-hero-card">
                <p className="truncate text-[10px] font-semibold text-slate-800">Senior WordPress Developer</p>
                <p className="truncate text-[9px] text-slate-400">vProxify · Remote</p>
                <span className="mt-1 inline-block rounded-full bg-amber-100 px-1.5 py-0.5 text-[8px] font-bold text-amber-700">
                  Follow up
                </span>
              </div>
            )}
            {column.cards.map((card) => (
              <div key={card.title} className="rounded-lg border border-slate-200 bg-white p-2 shadow-card">
                <p className="truncate text-[10px] font-semibold text-slate-800">{card.title}</p>
                <p className="truncate text-[9px] text-slate-400">{card.sub}</p>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
