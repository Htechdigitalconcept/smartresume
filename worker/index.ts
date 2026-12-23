/**
 * The server behind the built-in AI. Cloudflare serves the app's files directly; only
 * /api/* reaches this code (see wrangler.jsonc).
 *
 * It accepts the app's own resume tasks, never free-form prompts, applies daily limits
 * and logs none of the text it handles.
 */
import { buildPrompt, isTaskKind, MAX_OUTPUT_TOKENS, RETRY_NOTE, type TaskKind } from '../src/lib/ai/prompts';
import { AiLimiter, type LimitReply, type LimitRequest, type Limits } from './limiter';

export { AiLimiter };

export interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> };
  AI?: { run(model: string, input: Record<string, unknown>): Promise<unknown> };
  AI_LIMITER?: {
    idFromName(name: string): unknown;
    get(id: unknown): { fetch(url: string, init: RequestInit): Promise<Response> };
  };
  /** Optional overrides, set under "vars" in wrangler.jsonc. */
  AI_MODEL?: string;
  AI_DEVICE_LIMIT?: string;
  AI_NETWORK_LIMIT?: string;
  AI_DAILY_LIMIT?: string;
}

export const DEFAULT_MODEL = '@cf/google/gemma-4-26b-a4b-it';
/**
 * Daily requests. The total keeps a day within Cloudflare's free allowance of 10,000
 * neurons; the network limit is generous because mobile networks share addresses.
 */
export const DEFAULT_LIMITS: Limits = { device: 10, network: 40, total: 250 };
const MAX_BODY_CHARS = 60_000;

const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } });

const limitsFrom = (env: Env): Limits => {
  const read = (value: string | undefined, fallback: number) => (value && /^\d+$/.test(value.trim()) ? Number(value) : fallback);
  return {
    device: read(env.AI_DEVICE_LIMIT, DEFAULT_LIMITS.device),
    network: read(env.AI_NETWORK_LIMIT, DEFAULT_LIMITS.network),
    total: read(env.AI_DAILY_LIMIT, DEFAULT_LIMITS.total),
  };
};

const nextMidnightUtc = (now: Date) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1)).toISOString();

async function count(env: Env, request: Request, action: LimitRequest['action'], now: Date): Promise<LimitReply> {
  const limiter = env.AI_LIMITER!;
  const body: LimitRequest = {
    action,
    day: now.toISOString().slice(0, 10),
    ip: request.headers.get('cf-connecting-ip') ?? 'unknown',
    device: (request.headers.get('x-device-id') ?? '').slice(0, 64),
    limits: limitsFrom(env),
  };
  const response = await limiter.get(limiter.idFromName('daily')).fetch('https://limiter/', { method: 'POST', body: JSON.stringify(body) });
  return (await response.json()) as LimitReply;
}

const BLOCKED: Record<keyof Limits, string> = {
  device: 'You’ve used today’s free AI requests on this device.',
  network: 'Today’s free AI requests for your network are used up.',
  total: 'Today’s free AI allowance, shared by everyone, is used up.',
};

/** Workers AI models answer in one of two shapes. */
function replyOf(result: unknown): { text: string; cutOff: boolean } {
  const r = result as { response?: unknown; choices?: { message?: { content?: unknown }; finish_reason?: string }[] } | null;
  const choice = r?.choices?.[0];
  const content = choice?.message?.content ?? r?.response;
  const text = typeof content === 'string' ? content : content ? JSON.stringify(content) : '';
  return { text: text.trim(), cutOff: choice?.finish_reason === 'length' };
}

function modelInput(model: string, system: string, prompt: string, kind: TaskKind): Record<string, unknown> {
  return {
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: prompt },
    ],
    max_tokens: MAX_OUTPUT_TOKENS[kind],
    temperature: 0.4,
    // Models that "think" first can spend the whole answer doing it, at several times the cost.
    ...(/gemma-4|qwen3|glm/i.test(model) ? { chat_template_kwargs: { enable_thinking: false } } : {}),
  };
}

async function run(request: Request, env: Env, now: Date): Promise<Response> {
  // Browsers send Origin on every POST; refusing others stops other sites using the allowance.
  if (request.headers.get('origin') !== new URL(request.url).origin) return json({ error: 'Requests must come from this site.' }, 403);
  if (!request.headers.get('content-type')?.includes('application/json')) return json({ error: 'Send JSON.' }, 415);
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

  const taken = await count(env, request, 'take', now);
  if (!taken.ok) return json({ error: BLOCKED[taken.blockedBy ?? 'total'], resetsAt: nextMidnightUtc(now) }, 429);

  const model = env.AI_MODEL || DEFAULT_MODEL;
  let result: unknown;
  try {
    result = await env.AI!.run(model, modelInput(model, built.system, built.prompt, kind));
  } catch (error) {
    // Nothing was produced, so it doesn't count against anyone.
    await count(env, request, 'refund', now);
    const message = error instanceof Error ? error.message : String(error);
    console.error('Workers AI failed:', message.slice(0, 200));
    // Cloudflare's own daily allowance (error 4006) can run out before ours does.
    if (/\b4006\b|daily free allocation|neurons/i.test(message)) return json({ error: BLOCKED.total, resetsAt: nextMidnightUtc(now) }, 429);
    return json({ error: 'The free AI is busy or unavailable. Try again in a moment.' }, 502);
  }

  const reply = replyOf(result);
  if (reply.cutOff) return json({ error: 'The answer was cut off. Try with less text, such as fewer bullet points.' }, 502);
  if (!reply.text) return json({ error: 'The free AI gave an empty answer. Try again.' }, 502);
  return json({ text: reply.text, remaining: taken.remaining });
}

export async function handle(request: Request, env: Env, now = new Date()): Promise<Response> {
  const { pathname } = new URL(request.url);
  if (!pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
  if (pathname !== '/api/ai') return json({ error: 'Not found.' }, 404);
  const ready = Boolean(env.AI && env.AI_LIMITER);

  if (request.method === 'GET') {
    if (!ready) return json({ available: false });
    const { remaining } = await count(env, request, 'peek', now);
    return json({ available: true, remaining, limit: limitsFrom(env).device, resetsAt: nextMidnightUtc(now) });
  }
  if (request.method !== 'POST') return json({ error: 'Method not allowed.' }, 405);
  if (!ready) return json({ error: 'The free AI is not set up on this site.' }, 404);
  return run(request, env, now);
}

export default {
  fetch: (request: Request, env: Env) => handle(request, env),
};
