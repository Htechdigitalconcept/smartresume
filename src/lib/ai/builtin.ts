/**
 * The site's own free AI, served by worker/ (Cloudflare) or api/ (Vercel). It exists only
 * where one of those is set up: elsewhere the status check fails and the app doesn't offer it.
 */
import { newId } from '@/lib/model/ids';
import type { TaskKind } from './prompts';
import { AiError, type Fetcher } from './providers';

export const BUILTIN_URL = `${import.meta.env.BASE_URL}api/ai`;

/** Who processes the text, which depends on where the site is hosted. */
export type BuiltinService = 'cloudflare' | 'gemini' | 'unknown';

export const SERVICES: Record<BuiltinService, { name: string; privacy: string }> = {
  cloudflare: { name: 'Cloudflare’s AI service', privacy: 'Cloudflare says it does not store this text or train on it.' },
  gemini: {
    name: 'Google’s Gemini AI',
    privacy: 'Google may keep this text, use it to improve its products and have people review it, so leave out anything confidential.',
  },
  unknown: { name: 'the AI service this site uses', privacy: 'Ask whoever runs this site how that service handles your text.' },
};

export interface BuiltinStatus {
  service: BuiltinService;
  /** requests this device has left today */
  remaining: number;
  limit: number;
  /** ISO time the daily allowance renews */
  resetsAt: string;
}

const DEVICE_KEY = 'smartresume:device';

/** A random number for this browser, only used to share out the daily allowance. */
function deviceId(): string {
  try {
    let id = localStorage.getItem(DEVICE_KEY);
    if (!id) localStorage.setItem(DEVICE_KEY, (id = newId()));
    return id;
  } catch {
    return '';
  }
}

export async function builtinStatus(fetcher: Fetcher = fetch): Promise<BuiltinStatus | null> {
  try {
    const response = await fetcher(BUILTIN_URL, { headers: { 'x-device-id': deviceId() }, signal: AbortSignal.timeout(8000) });
    // A static host answers with a 404 or the app's own HTML page.
    if (!response.ok || !response.headers.get('content-type')?.includes('application/json')) return null;
    const body = (await response.json()) as Omit<BuiltinStatus, 'service'> & { service?: string; available?: boolean };
    const service = body.service === 'cloudflare' || body.service === 'gemini' ? body.service : 'unknown';
    return body.available ? { service, remaining: body.remaining, limit: body.limit, resetsAt: body.resetsAt } : null;
  } catch {
    return null;
  }
}

export const clockTime = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

export async function runBuiltin(
  request: { kind: TaskKind; input: unknown },
  options: { retry?: boolean; signal?: AbortSignal; fetcher?: Fetcher } = {},
): Promise<string> {
  const fetcher = options.fetcher ?? fetch;
  const timeout = AbortSignal.timeout(90_000);
  let response: Response;
  try {
    response = await fetcher(BUILTIN_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-device-id': deviceId() },
      body: JSON.stringify({ task: request.kind, input: request.input, retry: options.retry || undefined }),
      signal: options.signal ? AbortSignal.any([options.signal, timeout]) : timeout,
    });
  } catch (error) {
    if ((error as Error).name === 'AbortError') throw error;
    if ((error as Error).name === 'TimeoutError') throw new AiError('network', 'The built-in AI took too long to answer. Try again.', { cause: error });
    throw new AiError('network', 'Could not reach the built-in AI. Check your internet connection.', { cause: error });
  }
  const body = (await response.json().catch(() => null)) as { text?: string; error?: string; resetsAt?: string } | null;
  if (response.ok && body?.text) return body.text;
  if (!body?.error) throw new AiError('not-found', 'The built-in AI is not available right now.');
  if (response.status === 429) {
    const renews = body.resetsAt ? ` It renews at ${clockTime(body.resetsAt)}.` : '';
    throw new AiError('rate-limit', `${body.error}${renews} The rule-based assistant still works.`);
  }
  throw new AiError(response.status >= 500 ? 'server' : 'bad-response', body.error);
}
