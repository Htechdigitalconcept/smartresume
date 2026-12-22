/**
 * Runs the real sync migration in Postgres (PGlite) with stand-ins for Supabase's
 * auth schema and roles, then checks that users cannot reach each other's rows.
 */
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const ALICE = '11111111-1111-4111-8111-111111111111';
const BOB = '22222222-2222-4222-8222-222222222222';
const migration = readFileSync(new URL('../supabase/migrations/20261222000000_documents.sql', import.meta.url), 'utf8');

let db: PGlite;

/** Runs statements as a signed-in user (or signed out when `user` is empty). */
async function as<T = Record<string, unknown>>(user: string, sql: string, params: unknown[] = []) {
  return db.transaction(async (tx) => {
    await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [user]);
    await tx.exec(`set local role ${user ? 'authenticated' : 'anon'}`);
    return tx.query<T>(sql, params);
  });
}

const upsert = `insert into public.documents (user_id, kind, id, data, updated_at, deleted)
  values ($1, 'resume', $2, $3, $4, false)
  on conflict (user_id, kind, id) do update set data = excluded.data, updated_at = excluded.updated_at, deleted = excluded.deleted`;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    create schema auth;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable
      as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    create role anon nologin;
    create role authenticated nologin;
    grant usage on schema public, auth to anon, authenticated;
    grant execute on function auth.uid() to anon, authenticated;
  `);
  await db.exec(migration);
  await db.exec(migration); // must be safe to run twice
  await db.query('insert into auth.users (id) values ($1), ($2)', [ALICE, BOB]);
}, 60_000);

afterAll(async () => {
  await db.close();
});

describe('documents table', () => {
  it('lets a user write and read their own rows', async () => {
    await as(ALICE, upsert, [ALICE, 'r1', { name: 'Alice CV' }, '2026-12-01T10:00:00Z']);
    const { rows } = await as(ALICE, 'select id, data from public.documents');
    expect(rows).toEqual([{ id: 'r1', data: { name: 'Alice CV' } }]);
  });

  it('hides rows from other users and signed-out visitors', async () => {
    expect((await as(BOB, 'select * from public.documents')).rows).toHaveLength(0);
    await expect(as('', 'select * from public.documents')).rejects.toThrow(/permission denied/);
  });

  it('refuses writes into another account', async () => {
    await expect(as(BOB, upsert, [ALICE, 'r2', { name: 'x' }, '2026-12-01T10:00:00Z'])).rejects.toThrow(/row-level security/);
    expect((await as(BOB, `update public.documents set data = '{}'::jsonb where id = 'r1' returning id`)).rows).toHaveLength(0);
    expect((await as(BOB, `delete from public.documents where id = 'r1' returning id`)).rows).toHaveLength(0);
  });

  it('keeps the newest copy when an older one arrives late', async () => {
    // The app relies on a refused row not being returned.
    const stale = await as(ALICE, `${upsert} returning id`, [ALICE, 'r1', { name: 'stale' }, '2026-11-01T10:00:00Z']);
    expect(stale.rows).toEqual([]);
    let { rows } = await as(ALICE, `select data->>'name' as name from public.documents where id = 'r1'`);
    expect(rows).toEqual([{ name: 'Alice CV' }]);
    await as(ALICE, upsert, [ALICE, 'r1', { name: 'newer' }, '2026-12-02T10:00:00Z']);
    ({ rows } = await as(ALICE, `select data->>'name' as name from public.documents where id = 'r1'`));
    expect(rows).toEqual([{ name: 'newer' }]);
  });

  it('rejects rows that do not match the deletion flag, unknown kinds and oversized data', async () => {
    const insert = 'insert into public.documents (user_id, kind, id, data, updated_at, deleted) values ($1, $2, $3, $4, now(), $5)';
    await expect(as(ALICE, insert, [ALICE, 'resume', 'a', null, false])).rejects.toThrow(/documents_data_matches_deleted/);
    await expect(as(ALICE, insert, [ALICE, 'photo', 'a', {}, false])).rejects.toThrow(/check constraint/);
    await expect(as(ALICE, insert, [ALICE, 'resume', 'a', { big: 'x'.repeat(1_100_000) }, false])).rejects.toThrow(/documents_size/);
    await as(ALICE, insert, [ALICE, 'resume', 'gone', null, true]);
  });

  it('caps the number of documents per account but still allows updates', async () => {
    await db.query(
      `insert into public.documents (user_id, kind, id, data, updated_at)
       select $1, 'job', 'j' || n, '{}'::jsonb, now() from generate_series(1, 1999) n`,
      [BOB],
    );
    await as(BOB, upsert, [BOB, 'last', {}, '2026-12-01T10:00:00Z']);
    await expect(as(BOB, upsert, [BOB, 'one-too-many', {}, '2026-12-01T10:00:00Z'])).rejects.toThrow(/document limit/);
    await as(BOB, upsert, [BOB, 'last', { name: 'edited' }, '2026-12-03T10:00:00Z']);
  });
});
