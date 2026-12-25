/**
 * Anonymous install counting (hybrid identity):
 * - every install gets a random ID stored only in this browser (kv `install-id`);
 *   no fingerprinting, and the ID carries no personal details.
 * - the ID is reported once to the deployment's Supabase `installs` table (see
 *   supabase/migrations/20261225000000_installs.sql), then at most daily to refresh
 *   `last_seen`, and again when a signed-in account is linked — so signed-in users
 *   can be counted across devices by account, while everyone else counts as an
 *   anonymous install. That link is the only cross-device identity a website can
 *   honestly have; browsers expose no device identifier.
 * - reporting is best-effort: any failure (offline, table missing, storage blocked)
 *   is swallowed and retried on a later launch. Deleting all data removes the ID.
 */
import { z } from 'zod';
import { readSetting, writeSetting } from '@/lib/storage/settings';
import { syncConfig } from '@/lib/sync/config';

export interface InstallPingConfig {
  url: string;
  key: string;
}

const DAY_MS = 24 * 60 * 60 * 1000;

const reportSchema = z.object({
  firstReportedAt: z.string().default(''),
  lastReportedAt: z.string().default(''),
  accountId: z.string().default(''),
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

/**
 * Decides whether a report is due and builds its row. `account_id` is included
 * only when linking a new account, so anonymous daily refreshes never unlink an
 * account the server already knows about.
 */
export function planInstallPing(
  installId: string,
  state: InstallReportState,
  accountId: string | null,
  now: number,
): { row: Record<string, string>; next: InstallReportState } | null {
  const first = !state.firstReportedAt;
  const linking = Boolean(accountId) && state.accountId !== accountId;
  const last = Date.parse(state.lastReportedAt);
  const dailyDue = Number.isNaN(last) || now - last >= DAY_MS;
  if (!first && !linking && !dailyDue) return null;
  const nowIso = new Date(now).toISOString();
  return {
    row: {
      install_id: installId,
      last_seen: nowIso,
      ...(first ? { first_seen: nowIso } : {}),
      ...(linking && accountId ? { account_id: accountId } : {}),
    },
    next: {
      firstReportedAt: state.firstReportedAt || nowIso,
      lastReportedAt: nowIso,
      accountId: linking && accountId ? accountId : state.accountId,
    },
  };
}

/** Upserts one install row via PostgREST. Returns whether the server accepted it. */
export async function sendInstallPing(row: Record<string, string>, config: InstallPingConfig, fetchFn: typeof fetch): Promise<boolean> {
  try {
    const response = await fetchFn(`${config.url}/rest/v1/installs?on_conflict=install_id`, {
      method: 'POST',
      headers: {
        apikey: config.key,
        Authorization: `Bearer ${config.key}`,
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates,return=minimal',
      },
      body: JSON.stringify(row),
    });
    return response.ok;
  } catch {
    return false;
  }
}

export async function reportInstallWith(accountId: string | null, config: InstallPingConfig, fetchFn: typeof fetch): Promise<void> {
  const installId = await getOrCreateInstallId();
  const state = await readSetting('install-report', reportSchema, () => reportSchema.parse({}));
  const planned = planInstallPing(installId, state, accountId, Date.now());
  if (!planned) return;
  if (await sendInstallPing(planned.row, config, fetchFn)) await writeSetting('install-report', planned.next);
}

/** Reports this install (and links it to `accountId` when given). Never throws. */
export function reportInstall(accountId: string | null = null): Promise<void> {
  if (!syncConfig) return Promise.resolve();
  return reportInstallWith(accountId, syncConfig, (input, init) => fetch(input, init)).catch(() => undefined);
}
