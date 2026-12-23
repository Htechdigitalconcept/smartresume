/**
 * The sync engine against real IndexedDB code (fake-indexeddb) and an in-memory
 * server that applies the same "never replace a newer copy" rule as the database.
 * Other devices are simulated by writing to that server directly.
 */
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { createCoverLetter, createJob, createResume } from '@/lib/model/factory';
import type { CoverLetter, Resume } from '@/lib/model/schema';
import { exportBackup, restoreBackup, wipeAllData } from '@/lib/storage/backup';
import {
  deleteResume,
  getLetter,
  getResume,
  listLetters,
  listResumes,
  listVersions,
  saveJob,
  saveLetter,
  saveResume,
} from '@/lib/storage/repo';
import { hasPendingChanges, syncDocuments, type DocRef, type RemoteDoc, type RemoteStore, type SyncBase } from '@/lib/sync/engine';
import { loadSyncMemory, saveSyncMemory } from '@/lib/sync/memory';

const key = (d: DocRef) => `${d.kind}:${d.id}`;
/** A time relative to now, in minutes. */
const at = (minutes: number) => new Date(Date.now() + minutes * 60_000).toISOString();

class Server implements RemoteStore {
  rows = new Map<string, RemoteDoc>();
  writes = 0;
  /** Runs once, just before the next upload is applied. */
  beforeUpsert: (() => void) | null = null;

  // Postgres writes timestamps with "+00:00".
  private read = (d: RemoteDoc) => ({ ...structuredClone(d), updatedAt: d.updatedAt.replace('Z', '+00:00') });
  async list() {
    return [...this.rows.values()].map((d) => {
      const { kind, id, updatedAt, deleted } = this.read(d);
      return { kind, id, updatedAt, deleted };
    });
  }
  async fetch(items: DocRef[]) {
    return items.flatMap((i) => (this.rows.has(key(i)) ? [this.read(this.rows.get(key(i))!)] : []));
  }
  async upsert(docs: RemoteDoc[]) {
    this.beforeUpsert?.();
    this.beforeUpsert = null;
    return docs.flatMap((d) => {
      const row = this.rows.get(key(d));
      if (row && Date.parse(d.updatedAt) < Date.parse(row.updatedAt)) return [];
      this.rows.set(key(d), structuredClone(d));
      this.writes++;
      return [{ kind: d.kind, id: d.id }];
    });
  }

  /** Another device saves a resume. */
  edit(resume: Resume, name: string, updatedAt: string) {
    this.rows.set(`resume:${resume.id}`, { kind: 'resume', id: resume.id, updatedAt, deleted: false, data: { ...resume, name, updatedAt } });
  }
  /** Another device deletes a resume. */
  remove(id: string, updatedAt: string) {
    this.rows.set(`resume:${id}`, { kind: 'resume', id, updatedAt, deleted: true, data: null });
  }
  name(id: string) {
    return (this.rows.get(`resume:${id}`)?.data as Resume | null)?.name;
  }
}

let server: Server;
let base: SyncBase;

async function sync() {
  const outcome = await syncDocuments(server, base);
  base = outcome.base;
  return outcome.result;
}

const nothing = { downloaded: 0, uploaded: 0, removed: 0, kept: 0, skipped: 0, tooLarge: [] as string[] };
const addResume = (name: string, updatedAt = at(-60)) => saveResume({ ...createResume({ name }), updatedAt }, { touch: false });
const editResume = async (id: string, name: string, updatedAt = at(0)) =>
  saveResume({ ...(await getResume(id))!, name, updatedAt }, { touch: false });

beforeEach(async () => {
  await wipeAllData();
  server = new Server();
  base = {};
});

describe('syncDocuments', () => {
  it('uploads everything the first time, then has nothing left to do', async () => {
    await addResume('CV');
    await saveJob(createJob({ title: 'Accountant' }));
    await saveLetter(createCoverLetter({ name: 'Letter' }));

    expect(await sync()).toEqual({ ...nothing, uploaded: 3 });
    expect(await hasPendingChanges(base)).toBe(false);
    server.writes = 0;
    expect(await sync()).toEqual(nothing);
    expect(server.writes).toBe(0);
  });

  it('downloads what another device added', async () => {
    const theirs = createResume({ name: 'From phone' });
    server.edit(theirs, 'From phone', at(-5));

    expect(await sync()).toEqual({ ...nothing, downloaded: 1 });
    const local = await getResume(theirs.id);
    expect(local?.name).toBe('From phone');
    expect(local?.updatedAt).toMatch(/Z$/);
    expect(await sync()).toEqual(nothing);
  });

  it('copies a change made on one side only, without keeping extra copies', async () => {
    const resume = await addResume('v1');
    await sync();

    server.edit(resume, 'v2 from phone', at(-30));
    expect(await sync()).toEqual({ ...nothing, downloaded: 1 });
    expect((await getResume(resume.id))?.name).toBe('v2 from phone');

    await editResume(resume.id, 'v3 from here');
    expect(await hasPendingChanges(base)).toBe(true);
    expect(await sync()).toEqual({ ...nothing, uploaded: 1 });
    expect(server.name(resume.id)).toBe('v3 from here');
    expect(await listVersions(resume.id)).toHaveLength(0);
  });

  it('keeps the older resume as a version when both sides changed', async () => {
    const resume = await addResume('original');
    await sync();
    await editResume(resume.id, 'edited here', at(-20));
    server.edit(resume, 'edited on phone', at(-10));

    expect(await sync()).toEqual({ ...nothing, downloaded: 1, kept: 1 });
    expect((await getResume(resume.id))?.name).toBe('edited on phone');
    const versions = await listVersions(resume.id);
    expect(versions.map((v) => [v.label, v.data.name])).toEqual([['This device’s copy before sync', 'edited here']]);
    expect(await sync()).toEqual(nothing);
  });

  it('keeps the older letter as a second copy when both sides changed', async () => {
    const letter = await saveLetter({ ...createCoverLetter({ name: 'Letter' }), updatedAt: at(-60) }, { touch: false });
    await sync();
    await saveLetter({ ...letter, company: 'Edited here', updatedAt: at(-1) }, { touch: false });
    const phone: CoverLetter = { ...letter, company: 'Edited on phone', updatedAt: at(-10) };
    server.rows.set(`letter:${letter.id}`, { kind: 'letter', id: letter.id, updatedAt: phone.updatedAt, deleted: false, data: phone });

    expect(await sync()).toEqual({ ...nothing, uploaded: 2, kept: 1 });
    expect((await getLetter(letter.id))?.company).toBe('Edited here');
    const copies = (await listLetters()).filter((l) => l.id !== letter.id);
    expect(copies.map((l) => [l.name, l.company])).toEqual([['Letter (other device)', 'Edited on phone']]);
    expect(server.rows.size).toBe(2);
  });

  it('passes deletions both ways', async () => {
    const mine = await addResume('deleted here');
    const theirs = await addResume('deleted on phone');
    await sync();

    await deleteResume(mine.id);
    server.remove(theirs.id, at(-1));
    expect(await sync()).toEqual({ ...nothing, uploaded: 1, removed: 1 });
    expect(await listResumes()).toHaveLength(0);
    expect(server.rows.get(`resume:${mine.id}`)?.deleted).toBe(true);
    expect(await sync()).toEqual(nothing);
  });

  it('lets an edit win over a deletion, whichever side edited', async () => {
    const editedHere = await addResume('a');
    const editedThere = await addResume('b');
    await sync();

    await editResume(editedHere.id, 'a, still wanted', at(-30));
    server.remove(editedHere.id, at(-20));
    await deleteResume(editedThere.id);
    server.edit(editedThere, 'b, still wanted', at(-10));

    await sync();
    expect(server.name(editedHere.id)).toBe('a, still wanted');
    expect(server.rows.get(`resume:${editedHere.id}`)?.deleted).toBe(false);
    expect((await listResumes()).map((r) => r.name).sort()).toEqual(['a, still wanted', 'b, still wanted']);
    expect(await sync()).toEqual(nothing);
  });

  it('does not delete again a document that another device brought back', async () => {
    const resume = await addResume('CV');
    await sync();
    server.remove(resume.id, at(-10));
    expect((await sync()).removed).toBe(1);

    server.edit(resume, 'revived', at(-9));
    expect(await sync()).toEqual({ ...nothing, downloaded: 1 });
    expect((await getResume(resume.id))?.name).toBe('revived');
    expect(server.rows.get(`resume:${resume.id}`)?.deleted).toBe(false);
  });

  it('sends an edit even when another device’s clock is far ahead', async () => {
    const resume = await addResume('v1');
    await sync();
    server.edit(resume, 'from a fast clock', at(60 * 24 * 400));
    await sync();

    await editResume(resume.id, 'edited here');
    expect(await sync()).toEqual({ ...nothing, uploaded: 1 });
    expect(server.name(resume.id)).toBe('edited here');
    expect(await sync()).toEqual(nothing);
  });

  it('keeps an edit that the server refused because it had a newer copy', async () => {
    const resume = await addResume('v1');
    await sync();
    await editResume(resume.id, 'edited here', at(-5));
    server.beforeUpsert = () => server.edit(resume, 'phone got there first', at(-1));

    expect((await sync()).uploaded).toBe(0);
    expect(await hasPendingChanges(base)).toBe(true);
    expect(await sync()).toEqual({ ...nothing, downloaded: 1, kept: 1 });
    expect((await getResume(resume.id))?.name).toBe('phone got there first');
    expect((await listVersions(resume.id)).map((v) => v.data.name)).toEqual(['edited here']);
  });

  it('does not let a restored old backup overwrite newer cloud copies', async () => {
    const resume = await addResume('January', at(-100));
    await sync();
    const backup = await exportBackup();
    await editResume(resume.id, 'March', at(-50));
    await sync();
    await saveSyncMemory({ userId: 'u', lastSyncedAt: at(0), base });

    await restoreBackup(backup, 'replace');
    base = (await loadSyncMemory()).base;
    expect(base).toEqual({});

    await sync();
    expect(server.name(resume.id)).toBe('March');
    expect((await getResume(resume.id))?.name).toBe('March');
    expect((await listVersions(resume.id)).map((v) => v.data.name)).toContain('January');
  });

  it('leaves remote documents it cannot read alone', async () => {
    server.rows.set('resume:broken', { kind: 'resume', id: 'broken', updatedAt: at(-1), deleted: false, data: { nonsense: true } });
    expect(await sync()).toEqual({ ...nothing, skipped: 1 });
    expect(await listResumes()).toHaveLength(0);
    expect(server.writes).toBe(0);
  });

  describe('a document too large to upload', () => {
    const grow = async (id: string, updatedAt = at(-10)) => {
      const resume = (await getResume(id))!;
      return saveResume({ ...resume, name: 'Huge', profile: { ...resume.profile, headline: 'x'.repeat(800_000) }, updatedAt }, { touch: false });
    };

    it('is never replaced by the older cloud copy', async () => {
      const { id } = await addResume('Small');
      await sync();
      await grow(id);
      for (let i = 0; i < 3; i++) expect(await sync()).toEqual({ ...nothing, tooLarge: ['Huge'] });
      expect((await getResume(id))?.name).toBe('Huge');
      expect(server.name(id)).toBe('Small');
      expect(await listVersions(id)).toHaveLength(0);
      expect(await hasPendingChanges(base)).toBe(true);
    });

    it('is uploaded once it is small enough', async () => {
      const { id } = await addResume('Small');
      await sync();
      await grow(id);
      await sync();
      const { headline: _, ...profile } = (await getResume(id))!.profile;
      await saveResume({ ...(await getResume(id))!, name: 'Trimmed', profile: { ...profile, headline: '' }, updatedAt: at(-5) }, { touch: false });
      expect(await sync()).toEqual({ ...nothing, uploaded: 1 });
      expect(server.name(id)).toBe('Trimmed');
    });

    it('keeps an edit from another device once, not at every sync', async () => {
      const resume = await addResume('Small');
      await sync();
      await grow(resume.id);
      server.edit(resume, 'From phone', at(-20));
      expect(await sync()).toEqual({ ...nothing, kept: 1, tooLarge: ['Huge'] });
      expect(await sync()).toEqual({ ...nothing, tooLarge: ['Huge'] });
      expect((await listVersions(resume.id)).map((v) => v.data.name)).toEqual(['From phone']);
      expect((await getResume(resume.id))?.name).toBe('Huge');
    });

    it.each(['an older copy', 'a deletion'])('survives %s when an earlier version of the app wrongly marked it as synced', async (cloud) => {
      const resume = await addResume('Small');
      await sync();
      await grow(resume.id);
      if (cloud === 'a deletion') server.remove(resume.id, at(-20));
      base = { [`resume:${resume.id}`]: (await getResume(resume.id))!.updatedAt };
      await sync();
      await sync();
      expect((await getResume(resume.id))?.name).toBe('Huge');
    });
  });
});
