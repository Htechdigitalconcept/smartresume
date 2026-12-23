/**
 * Two-way sync of resumes, saved jobs and cover letters with a remote store.
 *
 * It remembers which version of each document was last in step on both sides (the
 * "base"). A document changed on one side only is copied to the other. When both
 * sides changed, the newer one wins and the other is kept: as a saved version for
 * resumes, as a second copy for letters. An edit beats a deletion.
 */
import { newId } from '@/lib/model/ids';
import { coverLetterSchema, jobPostingSchema, resumeSchema, type CoverLetter, type JobPosting, type Resume } from '@/lib/model/schema';
import {
  addTombstone,
  deleteJob,
  deleteLetter,
  deleteResume,
  getJob,
  getLetter,
  getResume,
  listJobs,
  listLetters,
  listResumes,
  listTombstones,
  saveJob,
  saveLetter,
  saveResume,
  saveVersion,
} from '@/lib/storage/repo';

export const SYNC_KINDS = ['resume', 'job', 'letter'] as const;
export type SyncKind = (typeof SYNC_KINDS)[number];

export type DocRef = { kind: SyncKind; id: string };

export interface RemoteMeta extends DocRef {
  updatedAt: string;
  deleted: boolean;
}

export interface RemoteDoc extends RemoteMeta {
  data: unknown;
}

export interface RemoteStore {
  list(): Promise<RemoteMeta[]>;
  fetch(items: DocRef[]): Promise<RemoteDoc[]>;
  /** Returns what was actually written: the server keeps a newer copy over an older one. */
  upsert(docs: RemoteDoc[]): Promise<DocRef[]>;
}

/** `kind:id` → `updatedAt` of the version that both sides last agreed on. */
export type SyncBase = Record<string, string>;

export interface SyncResult {
  downloaded: number;
  uploaded: number;
  removed: number;
  /** copies preserved because both sides had changed */
  kept: number;
  /** documents from the server that could not be read */
  skipped: number;
  /** names of documents that exist only here because the server would refuse their size */
  tooLarge: string[];
}

type LocalDoc = Resume | JobPosting | CoverLetter;

const SCHEMAS = { resume: resumeSchema, job: jobPostingSchema, letter: coverLetterSchema };
const GET = { resume: getResume, job: getJob, letter: getLetter };
const REMOVE = { resume: deleteResume, job: deleteJob, letter: deleteLetter };
const BATCH = 25;
/** The database refuses documents over 1 MB. */
const MAX_BYTES = 700_000;

const time = (iso: string) => Date.parse(iso);
// Postgres writes "+00:00" where the app writes "Z"; keep one format locally.
const toIso = (value: string | number) => new Date(value).toISOString();
const keyOf = (item: DocRef) => `${item.kind}:${item.id}`;
const sameVersion = (a: string, b: string | undefined) => Boolean(b) && time(a) === time(b!);
const nameOf = (doc: LocalDoc) => ('name' in doc ? doc.name : doc.title || doc.company) || 'Untitled';
const tooLarge = (doc: LocalDoc) => new TextEncoder().encode(JSON.stringify(doc)).length > MAX_BYTES;

const sameContent = (a: object, b: object) => stable({ ...a, updatedAt: '' }) === stable({ ...b, updatedAt: '' });

/** Key order differs after a round trip through Postgres, so compare sorted. */
function stable(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stable).join(',')}]`;
  if (value && typeof value === 'object') {
    const entries = Object.entries(value).filter(([, v]) => v !== undefined);
    return `{${entries.sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${JSON.stringify(k)}:${stable(v)}`)}}`;
  }
  return JSON.stringify(value) ?? 'null';
}

async function localDocuments() {
  const [resumes, jobs, letters] = await Promise.all([listResumes(), listJobs(), listLetters()]);
  const docs = new Map<string, DocRef & { doc: LocalDoc }>();
  for (const [kind, list] of [['resume', resumes], ['job', jobs], ['letter', letters]] as const) {
    for (const doc of list) docs.set(keyOf({ kind, id: doc.id }), { kind, id: doc.id, doc });
  }
  return docs;
}

export const countLocalDocuments = async () => (await localDocuments()).size;

/** True when something here still has to be sent. */
export async function hasPendingChanges(base: SyncBase) {
  const [local, tombstones] = await Promise.all([localDocuments(), listTombstones()]);
  return [...local].some(([key, { doc }]) => !sameVersion(doc.updatedAt, base[key])) || tombstones.some((t) => base[keyOf(t)]);
}

async function store(kind: SyncKind, doc: LocalDoc) {
  if (kind === 'resume') await saveResume(doc as Resume, { touch: false });
  else if (kind === 'job') await saveJob(doc as JobPosting, { touch: false });
  else await saveLetter(doc as CoverLetter, { touch: false });
}

/** True if the user changed or deleted the document after we read it. */
async function changedMeanwhile({ kind, id }: DocRef, seen: LocalDoc | undefined) {
  const now = await GET[kind](id).catch(() => seen);
  return now?.updatedAt !== seen?.updatedAt;
}

/** Keeps a document that is about to be replaced. Returns a new letter to upload. */
async function keepCopy(kind: SyncKind, doc: LocalDoc, from: 'this' | 'other'): Promise<CoverLetter | null> {
  if (kind === 'resume') {
    await saveVersion(doc as Resume, 'manual', from === 'this' ? 'This device’s copy before sync' : 'Copy from another device');
  } else if (kind === 'letter') {
    const letter = doc as CoverLetter;
    return saveLetter({ ...letter, id: newId(), name: `${letter.name} (${from} device)` });
  }
  return null;
}

export async function syncDocuments(remote: RemoteStore, base: SyncBase = {}): Promise<{ result: SyncResult; base: SyncBase }> {
  const result: SyncResult = { downloaded: 0, uploaded: 0, removed: 0, kept: 0, skipped: 0, tooLarge: [] };
  const [meta, local, tombstones] = await Promise.all([remote.list(), localDocuments(), listTombstones()]);
  const deletedHere = new Map(tombstones.map((t) => [keyOf(t), t.at]));

  const next: SyncBase = {};
  const pull: { item: RemoteMeta; conflict?: 'remote-wins' | 'local-wins' }[] = [];
  const push: RemoteDoc[] = [];
  const remove: (DocRef & { doc: LocalDoc; deletedAt: string })[] = [];

  /** Queues a local document. `over` is the remote version it replaces. */
  const upload = async (ref: DocRef, doc: LocalDoc, over?: string) => {
    const key = keyOf(ref);
    // Device clocks disagree: stamp it later than what it replaces, or the server ignores it.
    const updatedAt = over && time(doc.updatedAt) <= time(over) ? toIso(time(over) + 1) : doc.updatedAt;
    const data = { ...doc, updatedAt };
    if (tooLarge(data)) {
      result.tooLarge.push(nameOf(doc));
      // Still unsent. Remember only which remote version it is ahead of, or the next run
      // would take that older version for news and download it over this one.
      if (over) next[key] = over;
      return;
    }
    if (updatedAt !== doc.updatedAt) {
      if (await changedMeanwhile(ref, doc)) {
        if (base[key]) next[key] = base[key]!;
        return;
      }
      await store(ref.kind, data);
    }
    push.push({ kind: ref.kind, id: doc.id, updatedAt, deleted: false, data });
  };

  for (const item of meta) {
    const key = keyOf(item);
    const mine = local.get(key);
    const known = base[key];
    const remoteChanged = !sameVersion(item.updatedAt, known);
    if (!mine) {
      if (item.deleted) continue;
      const deletedAt = deletedHere.get(key);
      if (deletedAt && (known ? !remoteChanged : time(deletedAt) >= time(item.updatedAt))) {
        const updatedAt = toIso(Math.max(time(deletedAt), time(item.updatedAt) + 1));
        push.push({ kind: item.kind, id: item.id, updatedAt, deleted: true, data: null });
      } else pull.push({ item });
      continue;
    }
    // Older versions of the app marked documents too large to upload as in step; the server's
    // copy being the older one gives those away.
    const localChanged = !sameVersion(mine.doc.updatedAt, known) || time(mine.doc.updatedAt) > time(item.updatedAt);
    if (item.deleted) {
      if (localChanged) await upload(mine, mine.doc, item.updatedAt);
      else remove.push({ ...mine, deletedAt: item.updatedAt });
    } else if (!localChanged) {
      if (remoteChanged) pull.push({ item });
      else next[key] = known!;
    } else if (!remoteChanged) await upload(mine, mine.doc, item.updatedAt);
    else if (sameVersion(mine.doc.updatedAt, item.updatedAt)) next[key] = mine.doc.updatedAt;
    else pull.push({ item, conflict: time(item.updatedAt) > time(mine.doc.updatedAt) ? 'remote-wins' : 'local-wins' });
  }
  const listed = new Set(meta.map(keyOf));
  for (const [key, entry] of local) if (!listed.has(key)) await upload(entry, entry.doc);

  const wanted = new Map(pull.map((p) => [keyOf(p.item), p]));
  for (const fetched of await remote.fetch(pull.map((p) => p.item))) {
    const key = keyOf(fetched);
    const conflict = wanted.get(key)?.conflict;
    const parsed = SCHEMAS[fetched.kind].safeParse(fetched.data);
    if (!parsed.success || parsed.data.id !== fetched.id) {
      result.skipped++;
      if (base[key]) next[key] = base[key]!;
      continue;
    }
    const incoming = { ...parsed.data, updatedAt: toIso(fetched.updatedAt) } as LocalDoc;
    const mine = local.get(key)?.doc;
    // Edited while we were downloading: leave it for the next run.
    if (await changedMeanwhile(fetched, mine)) {
      if (base[key]) next[key] = base[key]!;
      continue;
    }
    const differs = !mine || !sameContent(mine, incoming);
    if (conflict && differs) {
      const copy = await keepCopy(fetched.kind, conflict === 'local-wins' ? incoming : mine!, conflict === 'local-wins' ? 'other' : 'this');
      if (copy) await upload({ kind: 'letter', id: copy.id }, copy);
      if (fetched.kind !== 'job') result.kept++;
    }
    if (conflict === 'local-wins') {
      await upload(fetched, mine!, fetched.updatedAt);
    } else {
      await store(fetched.kind, incoming);
      next[key] = incoming.updatedAt;
      if (differs) result.downloaded++;
    }
  }

  for (const entry of remove) {
    if (await changedMeanwhile(entry, entry.doc)) continue;
    await REMOVE[entry.kind](entry.id);
    // Date the marker when it was deleted, not now, so a later revival elsewhere wins.
    await addTombstone(entry.kind, entry.id, toIso(entry.deletedAt));
    result.removed++;
  }

  for (let i = 0; i < push.length; i += BATCH) {
    const batch = push.slice(i, i + BATCH);
    const written = new Set((await remote.upsert(batch)).map(keyOf));
    for (const doc of batch) {
      const key = keyOf(doc);
      if (written.has(key)) {
        result.uploaded++;
        if (!doc.deleted) next[key] = doc.updatedAt;
      } else if (base[key]) next[key] = base[key]!; // refused: compare again next time
    }
  }
  return { result, base: next };
}

export function describeResult(r: SyncResult) {
  const parts = [
    r.downloaded && `${r.downloaded} downloaded`,
    r.uploaded && `${r.uploaded} uploaded`,
    r.removed && `${r.removed} removed`,
    r.kept && `${r.kept} kept as a second copy`,
    r.skipped && `${r.skipped} could not be synced`,
    r.tooLarge.length && `too large to sync, so only on this device: ${r.tooLarge.map((name) => `“${name}”`).join(', ')}`,
  ].filter(Boolean);
  return parts.length ? parts.join(', ') : 'Everything is up to date';
}
