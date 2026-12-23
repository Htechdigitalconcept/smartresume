/**
 * Full backup and restore as a single JSON file. API keys are deliberately never
 * included, so a backup can be moved or shared without leaking credentials.
 */
import { z } from 'zod';
import { nowIso } from '@/lib/model/ids';
import { coverLetterSchema, jobPostingSchema, resumeSchema, resumeVersionSchema } from '@/lib/model/schema';
import { forgetSyncBase } from '@/lib/sync/memory';
import { database, destroyDatabase } from './db';
import { emitChange } from './events';
import { listAllVersions, listJobs, listLetters, listResumes, listUnreadable } from './repo';
import { loadPreferences, preferencesSchema, savePreferences } from './settings';

export const backupSchema = z.object({
  app: z.literal('smartresume'),
  format: z.literal(1),
  exportedAt: z.string(),
  resumes: z.array(resumeSchema),
  versions: z.array(resumeVersionSchema).default([]),
  jobs: z.array(jobPostingSchema).default([]),
  letters: z.array(coverLetterSchema).default([]),
  preferences: preferencesSchema.optional(),
  /** exactly as stored: documents this version of the app can't open, kept so they aren't lost */
  unreadable: z.array(z.object({ store: z.enum(['resumes', 'versions', 'jobs', 'letters']), record: z.looseObject({ id: z.string() }) })).default([]),
});
export type Backup = z.infer<typeof backupSchema>;

export async function exportBackup(): Promise<Backup> {
  return {
    app: 'smartresume',
    format: 1,
    exportedAt: nowIso(),
    resumes: await listResumes(),
    versions: await listAllVersions(),
    jobs: await listJobs(),
    letters: await listLetters(),
    preferences: await loadPreferences(),
    unreadable: await listUnreadable(),
  };
}

export function parseBackup(json: string): Backup {
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    throw new Error('That file is not valid JSON.');
  }
  // A single exported resume is also accepted.
  const single = resumeSchema.safeParse(data);
  if (single.success && typeof data === 'object' && data && 'sections' in data) {
    return { app: 'smartresume', format: 1, exportedAt: nowIso(), resumes: [single.data], versions: [], jobs: [], letters: [], unreadable: [] };
  }
  const parsed = backupSchema.safeParse(data);
  if (!parsed.success) throw new Error('That file is not a SmartResume backup, or it was edited and no longer matches the format.');
  return parsed.data;
}

export interface RestoreSummary {
  resumes: number;
  letters: number;
  jobs: number;
  skipped: number;
}

/** Merge keeps whichever copy was updated most recently. */
export async function restoreBackup(backup: Backup, mode: 'merge' | 'replace'): Promise<RestoreSummary> {
  const db = await database();
  const tx = db.transaction(['resumes', 'versions', 'jobs', 'letters'], 'readwrite');
  const summary: RestoreSummary = { resumes: 0, letters: 0, jobs: 0, skipped: 0 };
  if (mode === 'replace') {
    await Promise.all([
      tx.objectStore('resumes').clear(),
      tx.objectStore('versions').clear(),
      tx.objectStore('jobs').clear(),
      tx.objectStore('letters').clear(),
    ]);
  }
  for (const [store, key, list] of [
    ['resumes', 'resumes', backup.resumes],
    ['jobs', 'jobs', backup.jobs],
    ['letters', 'letters', backup.letters],
  ] as const) {
    for (const record of list) {
      const existing = await tx.objectStore(store).get(record.id);
      if (existing && existing.updatedAt >= record.updatedAt) summary.skipped++;
      else {
        await tx.objectStore(store).put(record as never);
        summary[key]++;
      }
    }
  }
  for (const version of backup.versions) await tx.objectStore('versions').put(version);
  // Never over a document that is there: the copy on this device may be the good one.
  for (const { store, record } of backup.unreadable) {
    if (!(await tx.objectStore(store).get(record.id))) await tx.objectStore(store).put(record as never);
  }
  await tx.done;
  if (mode === 'replace') {
    if (backup.preferences) await savePreferences(backup.preferences);
    await forgetSyncBase();
  }
  for (const topic of ['resumes', 'versions', 'jobs', 'letters'] as const) emitChange(topic);
  return summary;
}

/** Removes every resume, version, letter, job, setting and API key from this browser. */
export async function wipeAllData() {
  await destroyDatabase();
  for (const storage of [globalThis.localStorage, globalThis.sessionStorage]) {
    if (!storage) continue;
    for (const key of Object.keys(storage)) if (key.startsWith('smartresume')) storage.removeItem(key);
  }
  for (const topic of ['resumes', 'versions', 'jobs', 'letters', 'activity', 'settings'] as const) emitChange(topic);
}
