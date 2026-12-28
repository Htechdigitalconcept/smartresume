/**
 * Anonymous app-traffic recording for the owner console:
 * - one page view per route change (and on first load), bucketed by app area
 *   (`templates`, `editor`, …) — never the raw URL, so resume IDs and other
 *   per-item identifiers are never sent anywhere;
 * - counted against the same random browser install ID as install counting
 *   (see install.ts), reported to the deployment's Supabase `record_visit`
 *   RPC (see supabase/migrations/20261233000000_traffic.sql), which keeps a
 *   per-install-per-day visitor row plus anonymous per-area daily totals;
 * - the owner console (`/noaccess`) is never recorded;
 * - best-effort like install reporting: any failure (offline, function
 *   missing, storage blocked) is swallowed. Nothing is queued or retried —
 *   a missed view is simply missing from the counts.
 */
import { getOrCreateInstallId, type InstallPingConfig } from './install';
import { syncConfig } from '../sync/config';

/** App areas a page view can be bucketed into. Must match the SQL whitelist. */
export const TRAFFIC_AREAS = [
  'home',
  'dashboard',
  'templates',
  'examples',
  'bullet-bank',
  'import',
  'job-match',
  'tracker',
  'test-sprint',
  'paye-checker',
  'interview-prep',
  'cover-letters',
  'resume-check',
  'editor',
  'shared-resume',
  'settings',
  'privacy',
  'terms',
  'guide',
  'other',
] as const;
export type TrafficArea = (typeof TRAFFIC_AREAS)[number];

/** Friendly names for the owner console's top-areas list. */
export const TRAFFIC_AREA_LABELS: Record<string, string> = {
  home: 'Home',
  dashboard: 'Dashboard',
  templates: 'Templates',
  examples: 'Examples',
  'bullet-bank': 'Bullet Bank',
  import: 'Import CV',
  'job-match': 'Job Match',
  tracker: 'Applications tracker',
  'test-sprint': 'Test Sprint',
  'paye-checker': 'PAYE checker',
  'interview-prep': 'Interview prep',
  'cover-letters': 'Cover letters',
  'resume-check': 'Resume check',
  editor: 'Editor',
  'shared-resume': 'Shared resume',
  settings: 'Settings',
  privacy: 'Privacy',
  terms: 'Terms',
  guide: 'Guide',
  other: 'Other pages',
};

/**
 * The traffic area for a pathname, or `null` when the visit must not be
 * recorded at all (the owner console). Dynamic segments never leak into the
 * bucket — `/resumes/abc123` is just `editor`.
 */
export function trafficAreaForPath(pathname: string): TrafficArea | null {
  const path = pathname.split('?')[0].split('#')[0];
  if (path === '/noaccess' || path.startsWith('/noaccess/')) return null;
  if (path === '/' || path === '') return 'home';
  if (path === '/dashboard') return 'dashboard';
  if (path === '/templates') return 'templates';
  if (path === '/examples' || path.startsWith('/examples/')) return 'examples';
  if (path === '/bullets') return 'bullet-bank';
  if (path === '/import') return 'import';
  if (path === '/match') return 'job-match';
  if (path === '/applications') return 'tracker';
  if (path === '/test-sprint') return 'test-sprint';
  if (path === '/paye') return 'paye-checker';
  if (path === '/interview' || path.startsWith('/interview/')) return 'interview-prep';
  if (path === '/letters' || path.startsWith('/letters/')) return 'cover-letters';
  if (path.startsWith('/resumes/') && path.endsWith('/check')) return 'resume-check';
  if (path.startsWith('/resumes/')) return 'editor';
  if (path.startsWith('/r/')) return 'shared-resume';
  if (path === '/settings') return 'settings';
  if (path === '/privacy') return 'privacy';
  if (path === '/terms') return 'terms';
  if (path === '/guide') return 'guide';
  return 'other';
}

export interface VisitPingState {
  area: string;
  at: number;
}

/** Rapid repeats of the same area (double effects, instant redirects) count once. */
export const VISIT_DEDUPE_MS = 1500;

/**
 * Whether a page view should be sent, and its area. `null` means skip:
 * excluded path, or the same area was already counted moments ago.
 */
export function planVisitPing(pathname: string, last: VisitPingState | null, now: number): { area: TrafficArea } | null {
  const area = trafficAreaForPath(pathname);
  if (!area) return null;
  if (last && last.area === area && now - last.at < VISIT_DEDUPE_MS) return null;
  return { area };
}

/** Reports one page view via PostgREST. Returns whether the server accepted it. */
export async function sendVisitPing(
  area: string,
  installId: string,
  config: InstallPingConfig,
  fetchFn: typeof fetch,
): Promise<boolean> {
  try {
    const response = await fetchFn(`${config.url}/rest/v1/rpc/record_visit`, {
      method: 'POST',
      headers: {
        apikey: config.key,
        Authorization: `Bearer ${config.key}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ p_install_id: installId, p_area: area }),
    });
    return response.ok;
  } catch {
    return false;
  }
}

let lastPing: VisitPingState | null = null;
let installIdPromise: Promise<string> | null = null;
// Circuit breaker: if the RPC rejects a report (e.g. the traffic migration
// has not run yet), stop trying for this session instead of failing on
// every navigation. Recording resumes on the next load.
let reportingDisabled = false;

/** Records one page view for the current route. Never throws, never blocks. */
export function trackVisit(pathname: string): void {
  if (reportingDisabled) return;
  const config = syncConfig;
  if (!config) return;
  const now = Date.now();
  const planned = planVisitPing(pathname, lastPing, now);
  if (!planned) return;
  lastPing = { area: planned.area, at: now };
  installIdPromise ??= getOrCreateInstallId().catch(() => '');
  void installIdPromise
    .then(async (installId) => {
      if (!installId) return;
      const ok = await sendVisitPing(planned.area, installId, config, (input, init) => fetch(input, init));
      if (!ok) reportingDisabled = true;
    })
    .catch(() => undefined);
}
