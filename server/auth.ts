/**
 * Sign-in protection for the built-in AI on Supabase-backed deployments.
 *
 * The app sends the signed-in user's access token (Authorization: Bearer …).
 * We verify it against Supabase Auth (`/auth/v1/user`) — never by trusting
 * anything the client claims about itself — then resolve the account's tier
 * from its `entitlements` row (see supabase/migrations/20261234000000_hardening.sql):
 *
 * - **Premium tier** (`premium`/`pro`, active or in-period — or any signed-in
 *   account while Premium launches free): requests spend monthly AI credits
 *   via the `spend_ai_credit` RPC (see 20261235000000_credits.sql) instead of
 *   the free daily allowance.
 * - **Free tier** (only reachable once `AI_REQUIRE_ENTITLEMENT=1`): the
 *   endpoint refuses; hosts without a guard keep the daily limiter paths.
 *
 * Returns null when Supabase is not configured in the server environment;
 * the handler then falls back to the older per-device counting. Optional
 * bot protection: set `TURNSTILE_SECRET_KEY` (and `VITE_TURNSTILE_SITE_KEY`
 * when building the app) and requests must carry a Turnstile token.
 */
import type { AiGuard, AiTier } from './handler.js';

export interface GuardEnv {
  SUPABASE_URL?: string;
  SUPABASE_ANON_KEY?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  VITE_SUPABASE_URL?: string;
  VITE_SUPABASE_ANON_KEY?: string;
  VITE_SUPABASE_PUBLISHABLE_KEY?: string;
  AI_REQUIRE_ENTITLEMENT?: string;
  AI_PREMIUM_CREDITS?: string;
  AI_PRO_CREDITS?: string;
  TURNSTILE_SECRET_KEY?: string;
}

const bearerToken = (request: Request): string => /^Bearer\s+(.+)$/i.exec(request.headers.get('authorization') ?? '')?.[1] ?? '';

interface EntitlementRow {
  plan?: unknown;
  status?: unknown;
  current_period_end?: unknown;
  ai_credits?: unknown;
  ai_credits_reset_at?: unknown;
}

const allowanceFrom = (value: string | undefined, fallback: number): number => {
  const trimmed = value?.trim();
  return trimmed && /^\d+$/.test(trimmed) && Number(trimmed) > 0 ? Number(trimmed) : fallback;
};

export function supabaseGuard(env: GuardEnv, fetchFn: typeof fetch = fetch): AiGuard | null {
  const url = (env.SUPABASE_URL || env.VITE_SUPABASE_URL || '').replace(/\/+$/, '');
  const anon = env.SUPABASE_ANON_KEY || env.VITE_SUPABASE_ANON_KEY || env.VITE_SUPABASE_PUBLISHABLE_KEY || '';
  if (!url || !anon) return null;

  const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY?.trim() ?? '';
  const requireEntitlement = env.AI_REQUIRE_ENTITLEMENT === '1';
  const turnstileSecret = env.TURNSTILE_SECRET_KEY?.trim() ?? '';
  const authHeaders = (token: string) => ({ apikey: anon, Authorization: `Bearer ${token}` });
  const allowanceFor = (plan: string): number =>
    plan === 'pro' ? allowanceFrom(env.AI_PRO_CREDITS, 1500) : allowanceFrom(env.AI_PREMIUM_CREDITS, 500);

  const premiumActive = (row: EntitlementRow | null): boolean => {
    if (!row || (row.plan !== 'premium' && row.plan !== 'pro')) return false;
    if (row.status === 'active' || row.status === 'trialing') return true;
    return typeof row.current_period_end === 'string' && Date.parse(row.current_period_end) > Date.now();
  };

  const fetchRow = async (request: Request, userId: string): Promise<EntitlementRow | null> => {
    try {
      const query = `user_id=eq.${encodeURIComponent(userId)}&select=plan,status,current_period_end,ai_credits,ai_credits_reset_at`;
      const response = await fetchFn(`${url}/rest/v1/entitlements?${query}`, { headers: authHeaders(bearerToken(request)) });
      if (!response.ok) return null;
      const rows = (await response.json().catch(() => null)) as EntitlementRow[] | null;
      return Array.isArray(rows) ? (rows[0] ?? null) : null;
    } catch {
      return null;
    }
  };

  const resolveTier = async (request: Request, userId: string): Promise<AiTier> => {
    const row = await fetchRow(request, userId);
    const now = Date.now();
    const resetAt = typeof row?.ai_credits_reset_at === 'string' ? row.ai_credits_reset_at : null;
    const resetDue = !resetAt || Date.parse(resetAt) <= now;
    const nextReset = resetAt && !resetDue ? resetAt : new Date(now + 30 * 86_400_000).toISOString();
    if (premiumActive(row)) {
      const plan = row!.plan as 'premium' | 'pro';
      const allowance = allowanceFor(plan);
      return { plan, allowance, credits: resetDue ? allowance : Math.max(0, Number(row!.ai_credits) || 0), resetsAt: nextReset };
    }
    if (!requireEntitlement) {
      // Launch mode: Premium is free with a sign-in, so every verified account
      // rides the premium credit pool (granted on first spend by the RPC).
      const allowance = allowanceFor('premium');
      return { plan: 'premium', allowance, credits: allowance, resetsAt: nextReset };
    }
    return { plan: 'free', allowance: 0, credits: 0, resetsAt: null };
  };

  return {
    requireEntitlement,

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

    tierOf: resolveTier,

    async checkEntitlement(request, userId) {
      return (await resolveTier(request, userId)).plan !== 'free';
    },

    async spendCredit(request, userId, plan) {
      const allowance = allowanceFor(plan);
      try {
        // The service key (when configured) is what lets the RPC grant/upgrade
        // premium rows; a user token can only spend an existing balance.
        const headers = serviceKey
          ? { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` }
          : authHeaders(bearerToken(request));
        const response = await fetchFn(`${url}/rest/v1/rpc/spend_ai_credit`, {
          method: 'POST',
          headers: { ...headers, 'content-type': 'application/json' },
          body: JSON.stringify({ p_user_id: userId, p_plan: plan, p_allowance: allowance }),
        });
        if (!response.ok) return -1;
        const balance = Number(await response.json().catch(() => -1));
        return Number.isFinite(balance) ? balance : -1;
      } catch {
        return -1;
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
