/**
 * Sign-in protection for the built-in AI on Supabase-backed deployments.
 *
 * The app sends the signed-in user's access token (Authorization: Bearer …).
 * We verify it against Supabase Auth (`/auth/v1/user`) — never by trusting
 * anything the client claims about itself — and, once charging starts
 * (`AI_REQUIRE_ENTITLEMENT=1`), check the user's row in `entitlements`
 * (see supabase/migrations/20261234000000_hardening.sql) under their own
 * token, so RLS still applies.
 *
 * Returns null when Supabase is not configured in the server environment;
 * the handler then falls back to the older per-device counting. Optional
 * bot protection: set `TURNSTILE_SECRET_KEY` (and `VITE_TURNSTILE_SITE_KEY`
 * when building the app) and requests must carry a Turnstile token.
 */
import type { AiGuard } from './handler.js';

export interface GuardEnv {
  SUPABASE_URL?: string;
  SUPABASE_ANON_KEY?: string;
  VITE_SUPABASE_URL?: string;
  VITE_SUPABASE_ANON_KEY?: string;
  VITE_SUPABASE_PUBLISHABLE_KEY?: string;
  AI_REQUIRE_ENTITLEMENT?: string;
  TURNSTILE_SECRET_KEY?: string;
}

const bearerToken = (request: Request): string => /^Bearer\s+(.+)$/i.exec(request.headers.get('authorization') ?? '')?.[1] ?? '';

interface EntitlementRow {
  plan?: unknown;
  status?: unknown;
  current_period_end?: unknown;
}

export function supabaseGuard(env: GuardEnv, fetchFn: typeof fetch = fetch): AiGuard | null {
  const url = (env.SUPABASE_URL || env.VITE_SUPABASE_URL || '').replace(/\/+$/, '');
  const anon = env.SUPABASE_ANON_KEY || env.VITE_SUPABASE_ANON_KEY || env.VITE_SUPABASE_PUBLISHABLE_KEY || '';
  if (!url || !anon) return null;

  const turnstileSecret = env.TURNSTILE_SECRET_KEY?.trim() ?? '';
  const authHeaders = (token: string) => ({ apikey: anon, Authorization: `Bearer ${token}` });

  return {
    requireEntitlement: env.AI_REQUIRE_ENTITLEMENT === '1',

    async verifyUser(request) {
      const token = bearerToken(request);
      if (!token) return null;
      try {
        const response = await fetchFn(`${url}/auth/v1/user`, { headers: authHeaders(token) });
        if (!response.ok) return null;
        const user = (await response.json().catch(() => null)) as { id?: unknown } | null;
        return typeof user?.id === 'string' && user.id ? user.id : null;
      } catch {
        return null;
      }
    },

    async checkEntitlement(request, userId) {
      try {
        const query = `user_id=eq.${encodeURIComponent(userId)}&select=plan,status,current_period_end`;
        const response = await fetchFn(`${url}/rest/v1/entitlements?${query}`, { headers: authHeaders(bearerToken(request)) });
        if (!response.ok) return false;
        const rows = (await response.json().catch(() => null)) as EntitlementRow[] | null;
        const row = Array.isArray(rows) ? rows[0] : undefined;
        if (!row) return false;
        const premiumPlan = row.plan === 'premium' || row.plan === 'pro';
        const active = row.status === 'active' || row.status === 'trialing';
        const inPeriod = typeof row.current_period_end === 'string' && Date.parse(row.current_period_end) > Date.now();
        return premiumPlan && (active || inPeriod);
      } catch {
        return false;
      }
    },

    ...(turnstileSecret
      ? {
          async verifyBotCheck(request: Request) {
            const token = request.headers.get('x-turnstile-token') ?? '';
            if (!token) return false;
            try {
              const response = await fetchFn('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
                method: 'POST',
                body: new URLSearchParams({ secret: turnstileSecret, response: token }),
              });
              const verdict = (await response.json().catch(() => null)) as { success?: unknown } | null;
              return verdict?.success === true;
            } catch {
              return false;
            }
          },
        }
      : {}),
  };
}
