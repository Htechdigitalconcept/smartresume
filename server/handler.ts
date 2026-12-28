/**
 * The built-in AI's request handling, shared by every host: worker/ (Cloudflare) and
 * api/ (Vercel) only supply a model and somewhere to count requests.
 *
 * It accepts the app's own resume tasks, never free-form prompts, applies daily limits
 * and logs none of the text it handles.
 *
 * Imports here need the ".js" ending: Vercel runs these files as plain Node modules.
 */
import { buildPrompt, isTaskKind, RETRY_NOTE, type TaskKind } from '../src/lib/ai/prompts.js';
import type { LimitReply, LimitRequest, Limits } from '../worker/limiter.js';

/** Who processes the text. The app names it to the user before anything is sent. */
export type ServiceId = 'cloudflare' | 'gemini';

export interface AiService {
  id: ServiceId;
  limits: Limits;
  count(request: LimitRequest): Promise<LimitReply>;
  /** Throws when nothing was produced; AllowanceError when the provider's own allowance is used up. */
  generate(kind: TaskKind, prompt: { system: string; prompt: string }): Promise<{ text: string; cutOff: boolean }>;
}

export class AllowanceError extends Error {}

/**
 * Daily requests. The total keeps a day within Cloudflare's free allowance of 10,000
 * neurons; the network limit is generous because mobile networks share addresses.
 * Signed-in callers (where a guard is configured, see server/auth.ts) are counted
 * per account instead of per browser, because device ids are chosen by the client.
 */
export const DEFAULT_LIMITS: Limits = { device: 10, network: 40, total: 250, user: 20 };

/**
 * Optional sign-in protection supplied by the host (Supabase-backed deployments).
 * When present, POSTs must carry a verified user token; counting then keys on the
 * account. `requireEntitlement` flips on when charging starts: callers then also
 * need a premium entitlement row (see supabase/migrations/20261234000000_hardening.sql).
 */
export interface AiGuard {
  verifyUser(request: Request): Promise<string | null>;
  checkEntitlement?(request: Request, userId: string): Promise<boolean>;
  requireEntitlement?: boolean;
  verifyBotCheck?(request: Request): Promise<boolean>;
  /** The caller's plan tier and credit balance, when the host tracks them. */
  tierOf?(request: Request, userId: string): Promise<AiTier>;
  /** Spends one credit after a successful generation. Returns the new balance, or -1 when exhausted. */
  spendCredit?(request: Request, userId: string, plan: string): Promise<number>;
}

export interface AiTier {
  plan: 'free' | 'premium' | 'pro';
  /** Credits left in the current monthly pool (premium tiers only). */
  credits: number;
  /** The monthly pool size for the plan. */
  allowance: number;
  /** ISO time the pool refills, or null when not applicable. */
  resetsAt: string | null;
}
const MAX_BODY_CHARS = 60_000;

export interface LimitSettings {
  AI_DEVICE_LIMIT?: string;
  AI_NETWORK_LIMIT?: string;
  AI_DAILY_LIMIT?: string;
  AI_USER_LIMIT?: string;
}

export function limitsFrom(env: LimitSettings, defaults = DEFAULT_LIMITS): Limits {
  const read = (value: string | undefined, fallback: number) => (value && /^\d+$/.test(value.trim()) ? Number(value) : fallback);
  return {
    device: read(env.AI_DEVICE_LIMIT, defaults.device),
    network: read(env.AI_NETWORK_LIMIT, defaults.network),
    total: read(env.AI_DAILY_LIMIT, defaults.total),
    user: read(env.AI_USER_LIMIT, defaults.user),
  };
}

export const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } });

const nextMidnightUtc = (now: Date) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1)).toISOString();

const BLOCKED: Record<keyof Limits, string> = {
  device: 'You’ve used today’s built-in AI requests on this device.',
  network: 'Today’s built-in AI requests for your network are used up.',
  total: 'Today’s built-in AI allowance, shared by everyone, is used up.',
  user: 'You’ve used today’s built-in AI requests for your account.',
};

const UNAVAILABLE = 'The built-in AI is busy or unavailable. Try again in a moment.';

/** Browsers send Origin on every POST; refusing others stops other sites using the allowance. */
export function fromThisSite(request: Request): boolean {
  try {
    return new URL(request.headers.get('origin') ?? '').host === (request.headers.get('host') ?? new URL(request.url).host);
  } catch {
    return false;
  }
}

const logFailure = (what: string, error: unknown) => console.error(`${what}:`, (error instanceof Error ? error.message : String(error)).slice(0, 200));

export async function handleAi(
  request: Request,
  service: AiService | null,
  ip: string,
  now = new Date(),
  guard?: AiGuard,
): Promise<Response> {
  const userId = guard ? await guard.verifyUser(request).catch(() => null) : null;
  const tier = guard && userId && guard.tierOf ? await guard.tierOf(request, userId).catch(() => null) : null;
  const premiumTier = tier !== null && tier.plan !== 'free';
  const count = (action: LimitRequest['action']) =>
    service!.count({
      action,
      day: now.toISOString().slice(0, 10),
      ip,
      device: (request.headers.get('x-device-id') ?? '').slice(0, 64),
      ...(userId ? { user: userId } : {}),
      // Premium callers are metered by credits, not the daily limiter: keep the
      // total/network scopes, but lift the per-account daily cap.
      limits: premiumTier ? { ...service!.limits, user: 1_000_000 } : service!.limits,
    });

  if (request.method === 'GET') {
    if (!service) return json({ available: false });
    try {
      if (premiumTier) {
        return json({
          available: true,
          service: service.id,
          remaining: tier.credits,
          limit: tier.allowance,
          resetsAt: tier.resetsAt ?? nextMidnightUtc(now),
          plan: tier.plan,
          credits: tier.credits,
        });
      }
      const { remaining } = await count('peek');
      return json({
        available: true,
        service: service.id,
        remaining,
        limit: userId ? service.limits.user : service.limits.device,
        resetsAt: nextMidnightUtc(now),
        ...(tier ? { plan: tier.plan } : {}),
      });
    } catch (error) {
      logFailure('Counting AI requests failed', error);
      return json({ available: false });
    }
  }
  if (request.method !== 'POST') return json({ error: 'Method not allowed.' }, 405);
  if (!service) return json({ error: 'The built-in AI is not set up on this site.' }, 404);
  if (!fromThisSite(request)) return json({ error: 'Requests must come from this site.' }, 403);
  if (!request.headers.get('content-type')?.includes('application/json')) return json({ error: 'Send JSON.' }, 415);
  // With a guard configured, the allowance is spent by signed-in accounts only:
  // an unverified token (or a missing premium entitlement, once charging starts)
  // never reaches the model.
  if (guard) {
    if (!userId) {
      return json({ error: 'Sign in to use the built-in AI. It is a Premium perk — free with a free sign-in while Premium launches.' }, 401);
    }
    if (guard.requireEntitlement) {
      const entitled = tier
        ? tier.plan !== 'free'
        : guard.checkEntitlement
          ? await guard.checkEntitlement(request, userId).catch(() => false)
          : false;
      if (!entitled) {
        return json({ error: 'Built-in AI is a Premium feature and your account does not have it yet. The rule-based assistant still works.' }, 403);
      }
    }
    if (premiumTier && tier.credits <= 0) {
      return json(
        { error: 'You’re out of built-in AI credits for this month.', ...(tier.resetsAt ? { resetsAt: tier.resetsAt } : {}) },
        429,
      );
    }
    if (guard.verifyBotCheck && !(await guard.verifyBotCheck(request).catch(() => false))) {
      return json({ error: 'Bot check failed. Reload the page and try again.' }, 403);
    }
  }
  const raw = await request.text();
  if (raw.length > MAX_BODY_CHARS) return json({ error: 'That is too much text for one request.' }, 413);

  let kind: TaskKind;
  let built: { system: string; prompt: string };
  try {
    const body = JSON.parse(raw) as { task?: unknown; input?: unknown; retry?: unknown };
    if (!isTaskKind(body.task)) return json({ error: 'Unknown task.' }, 400);
    kind = body.task;
    built = buildPrompt(kind, body.input);
    if (body.retry) built.prompt += `\n\n${RETRY_NOTE}`;
  } catch {
    return json({ error: 'The request was not understood. Reload the page and try again.' }, 400);
  }

  let taken: LimitReply;
  try {
    taken = await count('take');
  } catch (error) {
    // Without a count there is no limit, so refuse rather than run up a bill.
    logFailure('Counting AI requests failed', error);
    return json({ error: UNAVAILABLE }, 503);
  }
  if (!taken.ok) return json({ error: BLOCKED[taken.blockedBy ?? 'total'], resetsAt: nextMidnightUtc(now) }, 429);

  let reply: { text: string; cutOff: boolean };
  try {
    reply = await service.generate(kind, built);
  } catch (error) {
    logFailure('Built-in AI failed', error);
    // Nothing was produced, so it doesn't count against anyone.
    await count('refund').catch((e: unknown) => logFailure('Refund failed', e));
    if (error instanceof AllowanceError) return json({ error: BLOCKED.total, resetsAt: nextMidnightUtc(now) }, 429);
    return json({ error: UNAVAILABLE }, 502);
  }
  if (reply.cutOff) return json({ error: 'The answer was cut off. Try with less text, such as fewer bullet points.' }, 502);
  if (!reply.text) return json({ error: 'The built-in AI gave an empty answer. Try again.' }, 502);
  // Only a produced answer spends a credit (failures above refund the daily
  // count and never reach here). A lost race to zero still serves this answer;
  // the next request is refused by the balance check above.
  let creditsLeft: number | undefined;
  if (premiumTier && guard?.spendCredit && userId) {
    creditsLeft = await guard.spendCredit(request, userId, tier.plan).catch(() => undefined);
  }
  return json({
    text: reply.text,
    remaining: creditsLeft ?? taken.remaining,
    ...(premiumTier ? { credits: creditsLeft !== undefined && creditsLeft >= 0 ? creditsLeft : Math.max(0, tier.credits - 1), plan: tier.plan } : {}),
  });
}
