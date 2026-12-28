/**
 * The built-in AI on Cloudflare. Cloudflare serves the app's files directly; only
 * /api/* reaches this code (see wrangler.jsonc). Requests are handled in server/handler.ts.
 */
import { MAX_OUTPUT_TOKENS, type TaskKind } from '../src/lib/ai/prompts';
import { AllowanceError, handleAi, json, limitsFrom, type AiService, type LimitSettings } from '../server/handler';
import { supabaseGuard, type GuardEnv } from '../server/auth';
import { functionConfigFrom, handleInstall, handleSupport, type FunctionEnv } from '../server/functions';
import { fetchJobPage, isSameSiteRequest, jobFetchOverLimit } from '../src/lib/jobs/fetch';
import { AiLimiter, type LimitReply } from './limiter';

export { AiLimiter };

/** The limits and model are optional overrides, set under "vars" in wrangler.jsonc. */
export interface Env extends LimitSettings, GuardEnv, FunctionEnv {
  ASSETS: { fetch(request: Request): Promise<Response> };
  AI?: { run(model: string, input: Record<string, unknown>): Promise<unknown> };
  AI_LIMITER?: {
    idFromName(name: string): unknown;
    get(id: unknown): { fetch(url: string, init: RequestInit): Promise<Response> };
  };
  AI_MODEL?: string;
}

export const DEFAULT_MODEL = '@cf/google/gemma-4-26b-a4b-it';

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

function serviceFrom(env: Env): AiService | null {
  const { AI: ai, AI_LIMITER: limiter } = env;
  if (!ai || !limiter) return null;
  const model = env.AI_MODEL || DEFAULT_MODEL;
  return {
    id: 'cloudflare',
    limits: limitsFrom(env),
    async count(request) {
      const response = await limiter.get(limiter.idFromName('daily')).fetch('https://limiter/', { method: 'POST', body: JSON.stringify(request) });
      return (await response.json()) as LimitReply;
    },
    async generate(kind, { system, prompt }) {
      try {
        return replyOf(await ai.run(model, modelInput(model, system, prompt, kind)));
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        // Cloudflare's own daily allowance (error 4006) can run out before ours does.
        throw /\b4006\b|daily free allocation|neurons/i.test(message) ? new AllowanceError(message) : error;
      }
    },
  };
}

export async function handle(request: Request, env: Env, now = new Date()): Promise<Response> {
  const { pathname, searchParams } = new URL(request.url);
  if (!pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
  if (pathname === '/api/job') {
    if (!isSameSiteRequest(request)) return json({ error: 'Requests must come from this site.' }, 403);
    if (jobFetchOverLimit(request.headers.get('cf-connecting-ip') ?? 'unknown')) {
      return json({ error: 'Too many link fetches. Wait a minute and try again.' }, 429);
    }
    try {
      return json(await fetchJobPage(searchParams.get('url') ?? ''));
    } catch (error) {
      return json({ error: error instanceof Error ? error.message : 'Could not fetch that page.' }, 502);
    }
  }
  if (pathname === '/api/install') {
    return handleInstall(request, functionConfigFrom(env), request.headers.get('cf-connecting-ip') ?? 'unknown');
  }
  if (pathname === '/api/support') {
    return handleSupport(request, functionConfigFrom(env), request.headers.get('cf-connecting-ip') ?? 'unknown');
  }
  if (pathname !== '/api/ai') return json({ error: 'Not found.' }, 404);
  return handleAi(request, serviceFrom(env), request.headers.get('cf-connecting-ip') ?? 'unknown', now, supabaseGuard(env) ?? undefined);
}

export default {
  fetch: (request: Request, env: Env) => handle(request, env),
};
