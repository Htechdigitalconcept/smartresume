/**
 * IndexedDB schema. All resume data stays in this database on the user's device
 * unless they explicitly enable cloud sync.
 */
import { deleteDB, openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { Activity, CoverLetter, JobPosting, Resume, ResumeVersion } from '@/lib/model/schema';

export const DB_NAME = 'smartresume';

interface Schema extends DBSchema {
  resumes: { key: string; value: Resume };
  versions: { key: string; value: ResumeVersion; indexes: { resumeId: string } };
  jobs: { key: string; value: JobPosting };
  letters: { key: string; value: CoverLetter };
  activity: { key: string; value: Activity; indexes: { at: string } };
  kv: { key: string; value: unknown };
}

export type Database = IDBPDatabase<Schema>;

let connection: Promise<Database> | null = null;

export function database(): Promise<Database> {
  if (typeof indexedDB === 'undefined') {
    return Promise.reject(new Error('This browser does not allow local storage (IndexedDB). Try a non-private window.'));
  }
  connection ??= openDB<Schema>(DB_NAME, 1, {
    upgrade(db) {
      db.createObjectStore('resumes', { keyPath: 'id' });
      db.createObjectStore('versions', { keyPath: 'id' }).createIndex('resumeId', 'resumeId');
      db.createObjectStore('jobs', { keyPath: 'id' });
      db.createObjectStore('letters', { keyPath: 'id' });
      db.createObjectStore('activity', { keyPath: 'id' }).createIndex('at', 'at');
      db.createObjectStore('kv');
    },
    blocking() {
      // A newer version (or "delete all data" in another tab) needs the connection closed.
      void closeDatabase();
    },
  });
  connection.catch(() => (connection = null));
  return connection;
}

export async function closeDatabase() {
  const open = connection;
  connection = null;
  (await open?.catch(() => null))?.close();
}

export async function destroyDatabase() {
  await closeDatabase();
  await deleteDB(DB_NAME);
}
