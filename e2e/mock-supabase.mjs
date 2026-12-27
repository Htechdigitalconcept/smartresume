/**
 * Test-only stand-in for the parts of Supabase the app uses: email-code sign-in and
 * the `documents` table. The table is real Postgres (PGlite) running the real
 * migration, so Row Level Security and the triggers apply. Not a Supabase replacement.
 */
import { PGlite } from '@electric-sql/pglite';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';

export const SIGN_IN_CODE = '123456';
const COLUMNS = ['user_id', 'kind', 'id', 'data', 'updated_at', 'deleted'];
const UPDATED_AT = `to_jsonb(updated_at) #>> '{}' as updated_at`;

async function createDatabase() {
  const db = new PGlite();
  await db.exec(`
    set timezone = 'UTC';
    create schema auth;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable
      as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    create role anon nologin;
    create role authenticated nologin;
    grant usage on schema public, auth to anon, authenticated;
    grant execute on function auth.uid() to anon, authenticated;
  `);
  await db.exec(readFileSync(new URL('../supabase/migrations/20261222000000_documents.sql', import.meta.url), 'utf8'));
  return db;
}

/** `?kind=eq.resume&id=in.(a,b)` → a WHERE clause. */
function where(params) {
  const clauses = [];
  const values = [];
  const bind = (value) => `$${values.push(value)}`;
  for (const [column, filter] of params) {
    if (['select', 'order', 'offset', 'limit', 'on_conflict', 'columns'].includes(column)) continue;
    if (!COLUMNS.includes(column)) throw new Error(`Unknown column ${column}`);
    if (filter.startsWith('eq.')) clauses.push(`${column} = ${bind(filter.slice(3))}`);
    else if (filter.startsWith('in.(')) {
      const list = filter.slice(4, -1).split(',').map((v) => v.replace(/^"|"$/g, ''));
      clauses.push(`${column} in (${list.map(bind).join(', ')})`);
    } else throw new Error(`Unsupported filter ${filter}`);
  }
  return { sql: clauses.length ? ` where ${clauses.join(' and ')}` : '', values };
}

function columns(select = '*') {
  const list = select === '*' ? COLUMNS : select.split(',');
  if (list.some((c) => !COLUMNS.includes(c))) throw new Error(`Unknown column in ${select}`);
  return list.map((c) => (c === 'updated_at' ? UPDATED_AT : c)).join(', ');
}

export async function startMockSupabase() {
  const db = await createDatabase();
  const users = new Map(); // email → user
  const passwords = new Map(); // email → password (set by signup)
  const sessions = new Map(); // access token → user
  const refreshTokens = new Map(); // refresh token → user

  /** Runs queries as the signed-in user, so RLS decides what they see. */
  const as = (userId, work) =>
    db.transaction(async (tx) => {
      await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [userId ?? '']);
      await tx.exec(`set local role ${userId ? 'authenticated' : 'anon'}`);
      return work(tx);
    });

  async function userFor(email) {
    if (!users.has(email)) {
      const user = { id: randomUUID(), email, aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() };
      await db.query('insert into auth.users (id) values ($1)', [user.id]);
      users.set(email, user);
    }
    return users.get(email);
  }

  function session(user) {
    const expires_at = Math.floor(Date.now() / 1000) + 3600;
    const part = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
    const access_token = `${part({ alg: 'HS256', typ: 'JWT' })}.${part({ sub: user.id, email: user.email, exp: expires_at })}.${randomUUID()}`;
    sessions.set(access_token, user);
    const refresh_token = randomUUID();
    refreshTokens.set(refresh_token, user);
    return { access_token, token_type: 'bearer', expires_in: 3600, expires_at, refresh_token, user };
  }

  async function auth(path, body, token) {
    if (path === 'settings') return [200, { external: { email: true, google: false } }];
    if (path === 'signup') {
      passwords.set(body.email, body.password);
      return [200, session(await userFor(body.email))];
    }
    if (path === 'token') {
      if (body.password !== undefined) {
        const user = users.get(body.email);
        if (!user || passwords.get(body.email) !== body.password)
          return [401, { code: 'invalid_credentials', msg: 'Invalid login credentials', message: 'Invalid login credentials' }];
        return [200, session(user)];
      }
      const refreshed = refreshTokens.get(body.refresh_token);
      if (!refreshed) return [401, { code: 'invalid_credentials', msg: 'Invalid Refresh Token', message: 'Invalid Refresh Token' }];
      return [200, session(refreshed)];
    }
    if (path === 'recover') return [200, {}];
    if (path === 'otp') return [200, {}];
    if (path === 'verify') {
      if (body.token !== SIGN_IN_CODE) return [403, { error_code: 'otp_expired', msg: 'Token has expired or is invalid' }];
      return [200, session(await userFor(body.email))];
    }
    if (path === 'user' && sessions.has(token)) return [200, sessions.get(token)];
    if (path === 'logout') {
      sessions.delete(token);
      return [204];
    }
    return [404, { msg: `Unsupported auth request: ${path}` }];
  }

  async function documents(method, params, body, user) {
    const { sql, values } = where(params);
    if (method === 'GET') {
      const order = (params.get('order') ?? 'kind.asc,id.asc').split(',').map((o) => o.split('.')[0]);
      if (order.some((c) => !COLUMNS.includes(c))) throw new Error('Unknown order column');
      const limit = Number(params.get('limit') ?? 1000);
      const offset = Number(params.get('offset') ?? 0);
      const query = `select ${columns(params.get('select') ?? '*')} from public.documents${sql} order by ${order.join(', ')} limit ${limit} offset ${offset}`;
      return [200, (await as(user?.id, (tx) => tx.query(query, values))).rows];
    }
    if (method === 'HEAD') {
      // supabase-js count queries: the total travels in content-range, like PostgREST.
      const counted = await as(user?.id, (tx) => tx.query(`select count(*)::int as n from public.documents${sql}`, values));
      return [200, undefined, { 'content-range': `*/${counted.rows[0].n}` }];
    }
    if (method === 'DELETE') {
      await as(user?.id, (tx) => tx.query(`delete from public.documents${sql}`, values));
      return [204];
    }
    if (method === 'POST') {
      const written = await as(user?.id, async (tx) => {
        const rows = [];
        for (const row of body) {
          const result = await tx.query(
            `insert into public.documents (user_id, kind, id, data, updated_at, deleted) values ($1, $2, $3, $4::jsonb, $5, $6)
             on conflict (user_id, kind, id) do update set data = excluded.data, updated_at = excluded.updated_at, deleted = excluded.deleted
             returning ${columns(params.get('select') ?? '*')}`,
            [row.user_id, row.kind, row.id, row.data === null ? null : JSON.stringify(row.data), row.updated_at, row.deleted],
          );
          rows.push(...result.rows);
        }
        return rows;
      });
      return [201, written];
    }
    return [405, { message: 'Unsupported method' }];
  }

  // 2026-12-13..26 day series for the admin_stats mock reply.
  const daySeries = (counts) => counts.map((count, i) => ({ day: `2026-12-${String(13 + i).padStart(2, '0')}`, count }));

  const server = createServer(async (req, res) => {
    const headers = {
      'access-control-allow-origin': '*',
      'access-control-allow-methods': 'GET, POST, PUT, PATCH, DELETE, HEAD, OPTIONS',
      'access-control-allow-headers': req.headers['access-control-request-headers'] ?? '*',
    };
    if (req.method === 'OPTIONS') return res.writeHead(204, headers).end();
    try {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString()) : undefined;
      const url = new URL(req.url, 'http://mock');
      const token = req.headers.authorization?.replace(/^Bearer /, '');
      const [status, reply, extra] = url.pathname.startsWith('/auth/v1/')
        ? await auth(url.pathname.slice('/auth/v1/'.length), body, token)
        : url.pathname === '/rest/v1/installs'
          ? // Anonymous install counting: accept the upsert, store nothing.
            req.method === 'POST'
            ? [201, undefined]
            : [200, []]
          : url.pathname === '/rest/v1/notices'
            ? // Owner notices: no notice is running in tests, so the banner stays hidden.
              req.method === 'GET'
              ? [200, []]
              : req.method === 'POST'
                ? [201, Array.isArray(body) ? body : [body]]
                : [204, undefined]
            : url.pathname === '/rest/v1/reviews'
            ? // User reviews: none exist in tests, so the homepage carousel stays hidden.
              req.method === 'GET'
              ? [200, []]
              : req.method === 'POST'
                ? [201, Array.isArray(body) ? body : [body]]
                : [204, undefined]
          : url.pathname === '/rest/v1/rpc/admin_stats'
            ? // Owner console aggregates (fixed week of 2026-12-13..26, like the unit fixtures).
              [200, {
                generated_at: '2026-12-26T10:00:00.000Z',
                accounts: { total: 128, new_7d: 9, new_30d: 31 },
                installs: { total: 402, signed_in: 177, accounts: 121, new_7d: 12, new_30d: 44, active_7d: 63, active_30d: 150 },
                documents: { resumes: 310, jobs: 96, letters: 41, updated_7d: 58, updated_30d: 190 },
                reviews: { total: 3, visible: 2, average: 4.5, prompted: 12, prompted_and_reviewed: 3 },
                signups_14d: daySeries([0, 1, 0, 2, 0, 1, 3, 0, 2, 1, 4, 2, 3, 5]),
                installs_14d: daySeries([1, 2, 1, 3, 2, 2, 4, 3, 2, 3, 5, 4, 3, 6]),
                documents_updated_14d: daySeries([4, 6, 3, 8, 5, 7, 9, 6, 8, 7, 10, 8, 9, 12]),
                top_referrers: [{ referrer_id: 'lagos-ads', installs: 17 }],
              }]
          : url.pathname === '/rest/v1/rpc/admin_users'
            ? [200, [
                { email: 'ada@example.com', created_at: '2026-12-20T09:00:00Z', last_sign_in_at: '2026-12-26T08:00:00Z', provider: 'google', resumes: 12, jobs: 3, letters: 1, reviewed: true, onboarded: true },
                { email: 'bola@example.com', created_at: '2026-11-01T09:00:00Z', last_sign_in_at: null, provider: 'email', resumes: 0, jobs: 0, letters: 0, reviewed: false, onboarded: false },
                { email: 'chidi@example.com', created_at: '2026-10-05T09:00:00Z', last_sign_in_at: '2026-10-20T09:00:00Z', provider: 'email', resumes: 2, jobs: 0, letters: 0, reviewed: false, onboarded: true },
              ]]
          : url.pathname === '/rest/v1/support_messages'
            ? // Support inbox: one open sample message for the console.
              req.method === 'GET'
              ? [200, [{ id: 's1', name: 'Funmi', email: 'funmi@example.com', message: 'My PDF download button does nothing in the editor.', done: false, created_at: '2026-12-25T10:00:00Z' }]]
              : req.method === 'POST'
                ? [201, Array.isArray(body) ? body : [body]]
                : [204, undefined]
          : url.pathname === '/rest/v1/admin_audit'
            ? req.method === 'GET'
              ? [200, [
                  { id: 'a1', actor_email: 'ada@example.com', action: 'notice.create', target: 'Maintenance window tonight', created_at: '2026-12-26T09:00:00Z' },
                  { id: 'a2', actor_email: 'ada@example.com', action: 'review.hide', target: 'r3', created_at: '2026-12-26T09:30:00Z' },
                ]]
              : req.method === 'POST'
                ? [201, Array.isArray(body) ? body : [body]]
                : [204, undefined]
          : url.pathname === '/rest/v1/rpc/review_summary'
            ? [200, { count: 0, average: 0 }]
          : url.pathname === '/rest/v1/rpc/submit_review'
            ? [200, {}]
          : url.pathname === '/rest/v1/documents'
            ? await documents(req.method, url.searchParams, body, sessions.get(token))
            : [404, { message: `Unsupported path ${url.pathname}` }];
      res
        .writeHead(status, { ...headers, 'content-type': 'application/json', ...(extra ?? {}) })
        .end(reply === undefined ? '' : JSON.stringify(reply));
    } catch (error) {
      console.error('mock supabase:', error.message);
      res.writeHead(400, { ...headers, 'content-type': 'application/json' }).end(JSON.stringify({ message: error.message, code: error.code }));
    }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));

  return {
    url: `http://127.0.0.1:${server.address().port}`,
    /** Every stored row, for assertions. */
    rows: async () => (await db.query(`select kind, id, deleted, data from public.documents order by kind, id`)).rows,
    close: async () => {
      server.close();
      server.closeAllConnections();
      await db.close();
    },
  };
}
