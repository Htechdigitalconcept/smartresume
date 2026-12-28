/**
 * The built-in AI on Vercel, answered by Google Gemini. Off until GEMINI_API_KEY is set.
 * See "Built-in AI" in README.md for every setting.
 */
import { AllowanceError, DEFAULT_LIMITS, handleAi, limitsFrom, type AiService } from '../server/handler.js';
import { supabaseGuard } from '../server/auth.js';
import { redisCounter } from '../server/redis-limiter.js';
import { MAX_OUTPUT_TOKENS } from '../src/lib/ai/prompts.js';
import { memoryCounter } from '../worker/limiter.js';

export const DEFAULT_MODEL = 'gemini-3.5-flash-lite';
/** Gemini counts its thinking against the output limit. */
const THINKING_TOKENS = 2048;
/** Below the function's own limit in vercel.json, so a slow answer is still refunded. */
const TIMEOUT_MS = 50_000;

/** Used without a Redis database: counts only what this copy of the function has seen. */
const countInMemory = memoryCounter();

interface GeminiReply {
  candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] }; finishReason?: string }[];
}

function serviceFrom(env: NodeJS.ProcessEnv): AiService | null {
  const key = env.GEMINI_API_KEY?.trim();
  if (!key) return null;
  const model = env.GEMINI_MODEL?.trim() || DEFAULT_MODEL;
  const url = env.UPSTASH_REDIS_REST_URL || env.KV_REST_API_URL;
  const token = env.UPSTASH_REDIS_REST_TOKEN || env.KV_REST_API_TOKEN;

  return {
    id: 'gemini',
    limits: limitsFrom(env, { ...DEFAULT_LIMITS, device: 15 }),
    count: url && token ? redisCounter({ url, token, secret: key }) : countInMemory,
    async generate(kind, { system, prompt }) {
      const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
        method: 'POST',
        // In a header, not the address: addresses end up in logs and error messages.
        headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: { maxOutputTokens: MAX_OUTPUT_TOKENS[kind] + THINKING_TOKENS, responseMimeType: 'application/json' },
        }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!response.ok) {
        const detail = (await response.json().catch(() => null)) as { error?: { message?: string } } | null;
        const message = `Gemini answered ${response.status}: ${detail?.error?.message ?? ''}`;
        // 429 also covers per-minute limits, which pass; only a daily one lasts until tomorrow.
        throw response.status === 429 && /per ?day/i.test(JSON.stringify(detail)) ? new AllowanceError(message) : new Error(message);
      }
      const candidate = ((await response.json()) as GeminiReply).candidates?.[0];
      const text = (candidate?.content?.parts ?? [])
        .filter((part) => !part.thought)
        .map((part) => part.text ?? '')
        .join('')
        .trim();
      return { text, cutOff: candidate?.finishReason === 'MAX_TOKENS' };
    },
  };
}

// Vercel sets this header itself, so callers can't choose their own address.
// When SUPABASE_URL/SUPABASE_ANON_KEY are set, callers must be signed in and are
// counted per account (see server/auth.ts); otherwise per-device counting applies.
const handle = (request: Request) =>
  handleAi(request, serviceFrom(process.env), request.headers.get('x-real-ip') ?? 'unknown', new Date(), supabaseGuard(process.env) ?? undefined);

export const GET = handle;
export const POST = handle;
