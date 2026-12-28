/**
 * Anonymous install counting (hybrid identity) + referral sharing:
 * - every install gets a random ID stored only in this browser (kv `install-id`);
 *   no fingerprinting, and the ID carries no personal details.
 * - the ID is reported once via the deployment's /api/install function (see
 *   server/functions.ts), which validates and rate-limits before writing the
 *   Supabase `installs` table, then at most daily to refresh
 *   `last_seen`, and again when a signed-in account is linked — so signed-in users
 *   can be counted across devices by account, while everyone else counts as an
 *   anonymous install. That link is the only cross-device identity a website can
 *   honestly have; browsers expose no device identifier.
 * - shared links carry `?ref=<install-id>`; the first referral a browser arrives
 *   with is stored (kv `install-referrer`) and reported once, crediting the
 *   install that brought this one in.
 * - reporting is best-effort: any failure (offline, table missing, storage blocked)
 *   is swallowed and retried on a later launch. Deleting all data removes the IDs.
 */
import { z } from 'zod';
import { readSetting, writeSetting } from '@/lib/storage/settings';
import { syncConfig } from '@/lib/sync/config';

export interface InstallPingConfig {
  url: string;
  key: string;
}

/** Same-origin reporting endpoint (Vercel api/ or the Cloudflare worker). */
export const INSTALL_URL = `${import.meta.env.BASE_URL}api/install`;

const DAY_MS = 24 * 60 * 60 * 1000;
const SHARE_NUDGE_INTERVAL_MS = 7 * DAY_MS;

const reportSchema = z.object({
  firstReportedAt: z.string().default(''),
  lastReportedAt: z.string().default(''),
  accountId: z.string().default(''),
  referrerSent: z.boolean().default(false),
});
export type InstallReportState = z.infer<typeof reportSchema>;

const newRandomId = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `install-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;

/** The random ID for this browser install, created once and kept on this device. */
export async function getOrCreateInstallId(): Promise<string> {
  const existing = await readSetting('install-id', z.string().min(1), () => '');
  if (existing) return existing;
  const id = newRandomId();
  await writeSetting('install-id', id);
  return id;
}

// ───────────────────────────── Referrals ─────────────────────────────

const REFERRER_RE = /^[A-Za-z0-9-]{1,64}$/;

/** A share link's referrer, if its `ref` param is well-formed. */
export function parseReferrer(search: string): string {
  const ref = new URLSearchParams(search).get('ref') ?? '';
  return REFERRER_RE.test(ref) ? ref : '';
}

/**
 * Records the first referral this browser arrives with (never overwrites, never
 * credits itself), then removes the param from the address bar so the clean URL
 * is what gets bookmarked or re-shared by hand. Returns the stored referrer.
 */
export async function captureReferral(): Promise<string> {
  const ref = parseReferrer(window.location.search);
  if (!ref) return '';
  try {
    const [ownId, existing] = await Promise.all([
      getOrCreateInstallId(),
      readSetting('install-referrer', z.string().default(''), () => ''),
    ]);
    const stored = existing || (ref !== ownId ? ref : '');
    if (stored && stored !== existing) await writeSetting('install-referrer', stored);
    return stored;
  } catch {
    return '';
  } finally {
    const url = new URL(window.location.href);
    url.searchParams.delete('ref');
    window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
  }
}

// ───────────────────────────── Reporting ─────────────────────────────

/**
 * Decides whether a report is due and builds its row. `account_id` is included
 * only when linking a new account, and `referrer_id` only until first sent, so
 * anonymous daily refreshes never overwrite either.
 */
export function planInstallPing(
  installId: string,
  state: InstallReportState,
  accountId: string | null,
  now: number,
  referrerId = '',
): { row: Record<string, string>; next: InstallReportState } | null {
  const first = !state.firstReportedAt;
  const linking = Boolean(accountId) && state.accountId !== accountId;
  const sendingReferrer = Boolean(referrerId) && !state.referrerSent;
  const last = Date.parse(state.lastReportedAt);
  const dailyDue = Number.isNaN(last) || now - last >= DAY_MS;
  if (!first && !linking && !dailyDue && !sendingReferrer) return null;
  const nowIso = new Date(now).toISOString();
  return {
    row: {
      install_id: installId,
      last_seen: nowIso,
      ...(first ? { first_seen: nowIso } : {}),
      ...(linking && accountId ? { account_id: accountId } : {}),
      ...(sendingReferrer ? { referrer_id: referrerId } : {}),
    },
    next: {
      firstReportedAt: state.firstReportedAt || nowIso,
      lastReportedAt: nowIso,
      accountId: linking && accountId ? accountId : state.accountId,
      referrerSent: state.referrerSent || sendingReferrer,
    },
  };
}

/**
 * Reports one install row to the same-origin function. Returns whether the
 * server accepted it — a static host without functions answers with the app
 * HTML (200), which must not count as recorded, hence the JSON check.
 */
export async function sendInstallPing(row: Record<string, string>, fetchFn: typeof fetch): Promise<boolean> {
  try {
    const response = await fetchFn(INSTALL_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(row),
    });
    return response.ok && (response.headers?.get('content-type') ?? '').includes('application/json');
  } catch {
    return false;
  }
}

export async function reportInstallWith(accountId: string | null, fetchFn: typeof fetch): Promise<void> {
  const installId = await getOrCreateInstallId();
  const state = await readSetting('install-report', reportSchema, () => reportSchema.parse({}));
  const referrerId = await readSetting('install-referrer', z.string().default(''), () => '').catch(() => '');
  const planned = planInstallPing(installId, state, accountId, Date.now(), referrerId);
  if (!planned) return;
  if (await sendInstallPing(planned.row, fetchFn)) await writeSetting('install-report', planned.next);
}

/** Reports this install (and links it to `accountId` when given). Never throws. */
export function reportInstall(accountId: string | null = null): Promise<void> {
  if (!syncConfig) return Promise.resolve();
  return reportInstallWith(accountId, (input, init) => fetch(input, init)).catch(() => undefined);
}

// ───────────────────────────── Sharing ─────────────────────────────

export const SHARE_TEXT = 'Build ATS-friendly resumes, cover letters and track applications — free and private. Created by Htech.';

/** The app URL carrying this install's referral code, for sharing. */
export async function referralShareUrl(): Promise<string> {
  const base = window.location.origin + import.meta.env.BASE_URL;
  const id = await getOrCreateInstallId().catch(() => '');
  return id ? `${base}?ref=${encodeURIComponent(id)}` : base;
}

/** Shares the referral link via the native sheet, falling back to the clipboard. */
export async function shareInvite(): Promise<'shared' | 'copied' | 'cancelled' | 'failed'> {
  const url = await referralShareUrl();
  const nav = typeof navigator !== 'undefined' ? navigator : undefined;
  if (nav && typeof nav.share === 'function') {
    try {
      await nav.share({ title: 'SmartResume', text: SHARE_TEXT, url });
      return 'shared';
    } catch {
      return 'cancelled';
    }
  }
  if (nav?.clipboard) {
    try {
      await nav.clipboard.writeText(url);
      return 'copied';
    } catch {
      return 'failed';
    }
  }
  return 'failed';
}

/** Happy-moment share nudges are welcome at most weekly, never on every win. */
export async function dueForShareNudge(now: number = Date.now()): Promise<boolean> {
  const last = await readSetting('share-nudge-at', z.number().default(0), () => 0).catch(() => 0);
  return now - last >= SHARE_NUDGE_INTERVAL_MS;
}

export async function recordShareNudge(now: number = Date.now()): Promise<void> {
  await writeSetting('share-nudge-at', now).catch(() => undefined);
}
