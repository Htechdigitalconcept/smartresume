/** Supabase client and the `documents` table as a RemoteStore. Loaded on demand. */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { syncConfig } from './config';
import { SYNC_KINDS, type DocRef, type RemoteDoc, type RemoteMeta, type RemoteStore } from './engine';

let client: SupabaseClient | null = null;

export function supabase(): SupabaseClient {
  if (!syncConfig) throw new Error('Cloud sync is not set up for this site.');
  // The "smartresume" prefix means "Delete all data" also removes the session.
  client ??= createClient(syncConfig.url, syncConfig.key, { auth: { storageKey: 'smartresume:auth', flowType: 'pkce' } });
  return client;
}

/** PostgREST returns at most 1000 rows per request. */
const PAGE = 1000;

interface Row {
  kind: RemoteMeta['kind'];
  id: string;
  updated_at: string;
  deleted: boolean;
}

const toMeta = (row: Row): RemoteMeta => ({ kind: row.kind, id: row.id, updatedAt: row.updated_at, deleted: row.deleted });

export function supabaseStore(db: SupabaseClient, userId: string): RemoteStore {
  const table = () => db.from('documents');
  return {
    async list() {
      const all: RemoteMeta[] = [];
      for (let from = 0; ; from += PAGE) {
        const { data, error } = await table()
          .select('kind,id,updated_at,deleted')
          .eq('user_id', userId)
          .order('kind')
          .order('id')
          .range(from, from + PAGE - 1);
        if (error) throw error;
        all.push(...(data as Row[]).map(toMeta));
        if (data.length < PAGE) return all;
      }
    },
    async fetch(items) {
      const docs: RemoteDoc[] = [];
      for (const kind of SYNC_KINDS) {
        const ids = items.filter((i) => i.kind === kind).map((i) => i.id);
        for (let i = 0; i < ids.length; i += 50) {
          const { data, error } = await table()
            .select('kind,id,updated_at,deleted,data')
            .eq('user_id', userId)
            .eq('kind', kind)
            .in('id', ids.slice(i, i + 50));
          if (error) throw error;
          docs.push(...(data as (Row & { data: unknown })[]).map((row) => ({ ...toMeta(row), data: row.data })));
        }
      }
      return docs;
    },
    async upsert(docs) {
      const rows = docs.map((d) => ({ user_id: userId, kind: d.kind, id: d.id, data: d.data, updated_at: d.updatedAt, deleted: d.deleted }));
      // Rows the server refused (it already has a newer copy) are not returned.
      const { data, error } = await table().upsert(rows, { onConflict: 'user_id,kind,id' }).select('kind,id');
      if (error) throw error;
      return data as DocRef[];
    },
  };
}
