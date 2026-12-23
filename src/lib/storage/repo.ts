/** CRUD for resumes, versions, job postings, cover letters and activity. */
import { duplicateResume } from '@/lib/model/factory';
import { newId, nowIso } from '@/lib/model/ids';
import {
  activitySchema,
  coverLetterSchema,
  jobPostingSchema,
  resumeSchema,
  resumeVersionSchema,
  type Activity,
  type CoverLetter,
  type JobPosting,
  type Resume,
  type ResumeVersion,
  type VersionReason,
} from '@/lib/model/schema';
import { database } from './db';
import { emitChange } from './events';

/** Automatic versions kept per resume; versions you save yourself are never pruned. */
export const MAX_AUTO_VERSIONS = 25;
const MAX_ACTIVITY = 150;

type Parser<T> = { safeParse(input: unknown): { success: true; data: T } | { success: false } };

/** Skips records that no longer validate rather than breaking the whole list; see listUnreadable. */
const valid = <T>(schema: Parser<T>, records: unknown[]): T[] =>
  records.flatMap((r) => {
    const parsed = schema.safeParse(r);
    return parsed.success ? [parsed.data] : [];
  });

const newestFirst = <T extends { updatedAt: string }>(list: T[]) => list.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

// ───────────────────────────── Resumes ─────────────────────────────

export async function listResumes(): Promise<Resume[]> {
  return newestFirst(valid(resumeSchema, await (await database()).getAll('resumes')));
}

export async function getResume(id: string): Promise<Resume | undefined> {
  const record = await (await database()).get('resumes', id);
  if (!record) return undefined;
  const parsed = resumeSchema.safeParse(record);
  if (!parsed.success) throw new Error('This resume is damaged and could not be opened.');
  return parsed.data;
}

export async function saveResume(resume: Resume, options: { touch?: boolean } = {}): Promise<Resume> {
  const value = options.touch === false ? resume : { ...resume, updatedAt: nowIso() };
  await (await database()).put('resumes', resumeSchema.parse(value));
  emitChange('resumes');
  return value;
}

export async function createAndSaveResume(resume: Resume, message = `Created “${resume.name}”`): Promise<Resume> {
  const saved = await saveResume(resume);
  await logActivity('create', message, saved.id);
  return saved;
}

export async function deleteResume(id: string): Promise<void> {
  const db = await database();
  const resume = await db.get('resumes', id);
  const tx = db.transaction(['resumes', 'versions'], 'readwrite');
  await tx.objectStore('resumes').delete(id);
  const index = tx.objectStore('versions').index('resumeId');
  for (const key of await index.getAllKeys(id)) await tx.objectStore('versions').delete(key);
  await tx.done;
  await addTombstone('resume', id);
  emitChange('resumes');
  emitChange('versions');
  if (resume) await logActivity('delete', `Deleted “${resume.name}”`);
}

export async function duplicateAndSave(id: string): Promise<Resume> {
  const source = await getResume(id);
  if (!source) throw new Error('Resume not found.');
  const names = new Set((await listResumes()).map((r) => r.name));
  let name = `${source.name} (copy)`;
  for (let n = 2; names.has(name); n++) name = `${source.name} (copy ${n})`;
  const copy = await saveResume(duplicateResume(source, name));
  await logActivity('duplicate', `Duplicated “${source.name}”`, copy.id);
  return copy;
}

// ───────────────────────────── Unreadable records ─────────────────────────────

const DOCUMENTS = { resumes: resumeSchema, versions: resumeVersionSchema, jobs: jobPostingSchema, letters: coverLetterSchema } as const;
export type DocumentStore = keyof typeof DOCUMENTS;

export interface UnreadableRecord {
  store: DocumentStore;
  record: { id: string };
}

/** Saved documents the lists leave out because they are damaged or from a newer version of the app. */
export async function listUnreadable(): Promise<UnreadableRecord[]> {
  const db = await database();
  const found: UnreadableRecord[] = [];
  for (const store of Object.keys(DOCUMENTS) as DocumentStore[]) {
    for (const record of await db.getAll(store)) if (!DOCUMENTS[store].safeParse(record).success) found.push({ store, record });
  }
  return found;
}

/** Leaves no deletion marker, so a good copy in the user's account is downloaded again. */
export async function deleteUnreadable(): Promise<void> {
  const db = await database();
  for (const { store, record } of await listUnreadable()) await db.delete(store, record.id);
  for (const topic of Object.keys(DOCUMENTS) as DocumentStore[]) emitChange(topic);
}

// ───────────────────────────── Versions ─────────────────────────────

export async function listVersions(resumeId: string): Promise<ResumeVersion[]> {
  const records = await (await database()).getAllFromIndex('versions', 'resumeId', resumeId);
  return valid(resumeVersionSchema, records).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export const listAllVersions = async (): Promise<ResumeVersion[]> => valid(resumeVersionSchema, await (await database()).getAll('versions'));

export async function getVersion(id: string): Promise<ResumeVersion | undefined> {
  const record = await (await database()).get('versions', id);
  return record ? resumeVersionSchema.parse(record) : undefined;
}

export async function saveVersion(resume: Resume, reason: VersionReason, label = ''): Promise<ResumeVersion> {
  const version: ResumeVersion = {
    id: newId(),
    resumeId: resume.id,
    label: label || defaultLabel(reason),
    reason,
    createdAt: nowIso(),
    data: structuredClone(resume),
  };
  const db = await database();
  await db.put('versions', version);
  if (reason !== 'manual') {
    const automatic = (await listVersions(resume.id)).filter((v) => v.reason !== 'manual');
    for (const old of automatic.slice(MAX_AUTO_VERSIONS)) await db.delete('versions', old.id);
  }
  emitChange('versions');
  return version;
}

const defaultLabel = (reason: VersionReason) =>
  ({
    manual: 'Saved version',
    'before-ai': 'Before AI changes',
    'before-restore': 'Before restoring',
    'before-tailor': 'Before tailoring',
    imported: 'As imported',
  })[reason];

export async function deleteVersion(id: string) {
  await (await database()).delete('versions', id);
  emitChange('versions');
}

/** Restores a version, first saving the current state so nothing is lost. */
export async function restoreVersion(versionId: string): Promise<Resume> {
  const db = await database();
  const version = resumeVersionSchema.parse(await db.get('versions', versionId));
  const current = await getResume(version.resumeId);
  if (current) await saveVersion(current, 'before-restore');
  const restored = await saveResume({ ...version.data, id: version.resumeId });
  await logActivity('restore', `Restored “${restored.name}” to an earlier version`, restored.id);
  return restored;
}

// ───────────────────────────── Job postings ─────────────────────────────

export async function listJobs(): Promise<JobPosting[]> {
  return newestFirst(valid(jobPostingSchema, await (await database()).getAll('jobs')));
}

export async function getJob(id: string): Promise<JobPosting | undefined> {
  const record = await (await database()).get('jobs', id);
  return record ? jobPostingSchema.parse(record) : undefined;
}

export async function saveJob(job: JobPosting, options: { touch?: boolean } = {}): Promise<JobPosting> {
  const value = options.touch === false ? job : { ...job, updatedAt: nowIso() };
  await (await database()).put('jobs', jobPostingSchema.parse(value));
  emitChange('jobs');
  return value;
}

export async function deleteJob(id: string) {
  await (await database()).delete('jobs', id);
  await addTombstone('job', id);
  emitChange('jobs');
}

// ───────────────────────────── Cover letters ─────────────────────────────

export async function listLetters(): Promise<CoverLetter[]> {
  return newestFirst(valid(coverLetterSchema, await (await database()).getAll('letters')));
}

export async function getLetter(id: string): Promise<CoverLetter | undefined> {
  const record = await (await database()).get('letters', id);
  return record ? coverLetterSchema.parse(record) : undefined;
}

export async function saveLetter(letter: CoverLetter, options: { touch?: boolean } = {}): Promise<CoverLetter> {
  const value = options.touch === false ? letter : { ...letter, updatedAt: nowIso() };
  await (await database()).put('letters', coverLetterSchema.parse(value));
  emitChange('letters');
  return value;
}

export async function deleteLetter(id: string) {
  await (await database()).delete('letters', id);
  await addTombstone('letter', id);
  emitChange('letters');
}

// ───────────────────────────── Activity ─────────────────────────────

/** Activity entries only ever contain document names, never resume content. */
export async function logActivity(type: Activity['type'], message: string, resumeId = '') {
  const db = await database();
  await db.put('activity', activitySchema.parse({ id: newId(), at: nowIso(), type, message, resumeId }));
  const keys = await db.getAllKeysFromIndex('activity', 'at');
  for (const key of keys.slice(0, Math.max(0, keys.length - MAX_ACTIVITY))) await db.delete('activity', key);
  emitChange('activity');
}

export async function listActivity(limit = 10): Promise<Activity[]> {
  const records = await (await database()).getAllFromIndex('activity', 'at');
  return valid(activitySchema, records).reverse().slice(0, limit);
}

export async function clearActivity() {
  await (await database()).clear('activity');
  emitChange('activity');
}

// ───────────────────────────── Deletion markers (for sync) ─────────────────────────────

export interface Tombstone {
  kind: 'resume' | 'job' | 'letter';
  id: string;
  at: string;
}

export async function listTombstones(): Promise<Tombstone[]> {
  return ((await (await database()).get('kv', 'tombstones')) as Tombstone[] | undefined) ?? [];
}

export async function addTombstone(kind: Tombstone['kind'], id: string, at = nowIso()) {
  const db = await database();
  const list = (await listTombstones()).filter((t) => !(t.kind === kind && t.id === id));
  await db.put('kv', [...list, { kind, id, at }].slice(-500), 'tombstones');
}
