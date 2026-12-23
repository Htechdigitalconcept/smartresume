import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { createJob, createResume } from '@/lib/model/factory';
import { exportBackup, parseBackup, restoreBackup, wipeAllData } from '@/lib/storage/backup';
import { database } from '@/lib/storage/db';
import { deleteUnreadable, listResumes, listUnreadable, saveJob, saveResume, saveVersion } from '@/lib/storage/repo';

const damage = async (id: string) => (await database()).put('resumes', { id, name: 'From the future', sections: 'v9' } as never);

beforeEach(wipeAllData);

describe('documents that can’t be read', () => {
  it('are reported rather than silently left out', async () => {
    await saveResume(createResume({ name: 'Fine' }));
    await damage('bad');
    expect((await listResumes()).map((r) => r.name)).toEqual(['Fine']);
    expect(await listUnreadable()).toEqual([{ store: 'resumes', record: { id: 'bad', name: 'From the future', sections: 'v9' } }]);
  });

  it('survive a backup and restore exactly as they were', async () => {
    const lost = createResume({ name: 'Lost' });
    await saveVersion(lost, 'manual', 'Last good copy');
    await damage(lost.id);
    const file = JSON.stringify(await exportBackup());
    await wipeAllData();
    await restoreBackup(parseBackup(file), 'replace');
    expect(await listUnreadable()).toEqual([{ store: 'resumes', record: { id: lost.id, name: 'From the future', sections: 'v9' } }]);
    expect((await exportBackup()).versions.map((v) => v.label)).toEqual(['Last good copy']);
  });

  it('never replace a good copy when restored', async () => {
    const resume = createResume({ name: 'Good' });
    await damage(resume.id);
    const backup = await exportBackup();
    await saveResume(resume);
    await restoreBackup(backup, 'merge');
    expect((await listResumes()).map((r) => r.name)).toEqual(['Good']);
  });

  it('can be removed without touching the rest', async () => {
    await saveResume(createResume());
    await damage('bad');
    await deleteUnreadable();
    expect(await listUnreadable()).toEqual([]);
    expect(await listResumes()).toHaveLength(1);
  });
});

describe('backup files', () => {
  it('from before this version still restore', async () => {
    await saveResume(createResume({ name: 'Old' }));
    await saveJob(createJob({ title: 'Cook' }));
    const { unreadable: _, ...old } = await exportBackup();
    await wipeAllData();
    expect(await restoreBackup(parseBackup(JSON.stringify(old)), 'merge')).toMatchObject({ resumes: 1, jobs: 1 });
  });
  it('that are something else are refused', () => {
    expect(() => parseBackup('hello')).toThrow(/JSON/);
    expect(() => parseBackup('{"app":"other"}')).toThrow(/not a SmartResume backup/);
  });
});
