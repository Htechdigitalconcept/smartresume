/**
 * Vercel Serverless Function backing SmartResume's built-in AI via Google Gemini.
 * Set GEMINI_API_KEY in Vercel Project Settings → Environment Variables.
 * Optional: GEMINI_MODEL (default "gemini-2.5-flash"), AI_DEVICE_LIMIT, AI_DAILY_LIMIT.
 */
import { buildPrompt, isTaskKind, MAX_OUTPUT_TOKENS, RETRY_NOTE, type TaskKind } from '../src/lib/ai/prompts';

const DEFAULT_MODEL = 'gemini-2.5-flash';
const MAX_BODY_CHARS = 60_000;

interface VercelRequestLike {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: unknown;
}

interface VercelResponseLike {
  status(code: number): VercelResponseLike;
  setHeader(name: string, value: string): VercelResponseLike;
  json(body: unknown): void;
}

const counters = new Map<string, number>();
let currentDay = '';

function resetIfNewDay(now: Date) {
  const day = now.toISOString().slice(0, 10);
  if (day !== currentDay) {
    counters.clear();
    currentDay = day;
  }
}

const readInt = (value: string | undefined, fallback: number) => (value && /^\d+$/.test(value.trim()) ? Number(value) : fallback);

const nextMidnightUtc = (now: Date) =>
  new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1)).toISOString();

function header(req: VercelRequestLike, name: string): string {
  const v = req.headers[name.toLowerCase()];
  return Array.isArray(v) ? v[0] ?? '' : v ?? '';
}

function send(res: VercelResponseLike, status: number, body: unknown) {
  res.setHeader('cache-control', 'no-store');
  res.setHeader('x-content-type-options', 'nosniff');
  res.status(status).json(body);
}

export default async function handler(req: VercelRequestLike, res: VercelResponseLike) {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const model = process.env.GEMINI_MODEL?.trim() || DEFAULT_MODEL;
  const deviceLimit = readInt(process.env.AI_DEVICE_LIMIT, 15);
  const dailyLimit = readInt(process.env.AI_DAILY_LIMIT, 250);
  const now = new Date();
  resetIfNewDay(now);

  const deviceId = (header(req, 'x-device-id') || header(req, 'x-forwarded-for') || 'anon').slice(0, 64);
  const deviceKey = `d:${deviceId}`;
  const totalKey = 'total';
  const deviceUsed = counters.get(deviceKey) ?? 0;
  const totalUsed = counters.get(totalKey) ?? 0;
  const remaining = Math.max(0, Math.min(deviceLimit - deviceUsed, dailyLimit - totalUsed));
  const resetsAt = nextMidnightUtc(now);

  if (req.method === 'GET') {
    if (!apiKey) return send(res, 200, { available: false });
    return send(res, 200, { available: true, remaining, limit: deviceLimit, resetsAt });
  }

  if (req.method !== 'POST') {
    return send(res, 405, { error: 'Method not allowed.' });
  }

  if (!apiKey) {
    return send(res, 503, { error: 'Built-in Gemini AI is not configured on this server yet.' });
  }

  const origin = header(req, 'origin');
  const host = header(req, 'host');
  if (origin && host) {
    try {
      if (new URL(origin).host !== host) return send(res, 403, { error: 'Cross-origin requests are not allowed.' });
    } catch {
      return send(res, 403, { error: 'Invalid origin.' });
    }
  }

  if (remaining <= 0) {
    const error =
      totalUsed >= dailyLimit
        ? 'Today’s free AI allowance, shared by everyone, is used up.'
        : 'You’ve used today’s free AI requests on this device.';
    return send(res, 429, { error, resetsAt });
  }

  const rawBody = typeof req.body === 'string' ? req.body : JSON.stringify(req.body ?? {});
  if (rawBody.length > MAX_BODY_CHARS) {
    return send(res, 413, { error: 'Request is too large.' });
  }

  let parsed: { task?: unknown; input?: unknown; retry?: unknown };
  try {
    parsed = typeof req.body === 'string' ? JSON.parse(req.body) : ((req.body ?? {}) as typeof parsed);
  } catch {
    return send(res, 400, { error: 'Invalid JSON body.' });
  }

  if (!isTaskKind(parsed.task)) {
    return send(res, 400, { error: 'Unknown AI task.' });
  }

  let prompt;
  try {
    prompt = buildPrompt(parsed.task as TaskKind, parsed.input);
  } catch {
    return send(res, 400, { error: 'Invalid task input.' });
  }

  const userText = parsed.retry ? `${prompt.user}\n\n${RETRY_NOTE}` : prompt.user;

  counters.set(deviceKey, deviceUsed + 1);
  counters.set(totalKey, totalUsed + 1);

  try {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const upstream = await fetch(endpoint, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: prompt.system }] },
        contents: [{ role: 'user', parts: [{ text: userText }] }],
        generationConfig: {
          temperature: 0.4,
          maxOutputTokens: MAX_OUTPUT_TOKENS,
        },
      }),
    });

    if (upstream.status === 429) {
      counters.set(deviceKey, deviceUsed);
      counters.set(totalKey, totalUsed);
      return send(res, 429, { error: 'Gemini rate limit reached. Please try again in a moment.', resetsAt });
    }

    if (!upstream.ok) {
      counters.set(deviceKey, deviceUsed);
      counters.set(totalKey, totalUsed);
      return send(res, 502, { error: 'The AI service returned an error. Please try again.' });
    }

    const data = (await upstream.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] }; finishReason?: string }[];
    };
    const text =
      data.candidates?.[0]?.content?.parts
        ?.map((p) => p.text ?? '')
        .join('')
        .trim() ?? '';

    if (!text) {
      counters.set(deviceKey, deviceUsed);
      counters.set(totalKey, totalUsed);
      return send(res, 502, { error: 'The AI returned an empty response. Please try again.' });
    }

    const nextRemaining = Math.max(0, Math.min(deviceLimit - (deviceUsed + 1), dailyLimit - (totalUsed + 1)));
    return send(res, 200, { text, remaining: nextRemaining });
  } catch {
    counters.set(deviceKey, deviceUsed);
    counters.set(totalKey, totalUsed);
    return send(res, 502, { error: 'Could not reach the AI service. Please try again.' });
  }
}
