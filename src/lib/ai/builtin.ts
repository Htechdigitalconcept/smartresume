/**
 * The site's own built-in AI, served by worker/ (Cloudflare) or api/ (Vercel). It exists only
 * where one of those is set up: elsewhere the status check fails and the app doesn't offer it.
 * Where the deployment has Supabase configured, requests carry the signed-in user's access
 * token and are counted per account (see server/auth.ts); signed-out calls still work on
 * hosts without that protection, counted per device.
 */
import { newId } from '@/lib/model/ids';
import { supabase } from '../sync/supabase';
import { syncConfig } from '../sync/config';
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
  /** requests left today (free tier) or AI credits left this month (Premium) */
  remaining: number;
  limit: number;
  /** ISO time the allowance renews (daily, or the monthly credit reset) */
  resetsAt: string;
  /** Account plan when the server reported one ('premium' | 'pro' | 'free'). */
  plan?: string;
  /** AI credits left this month, on Premium plans. */
  credits?: number;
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

/** The signed-in user's access token, or '' when signed out / sync is off. */
async function accessToken(): Promise<string> {
  if (!syncConfig) return '';
  try {
    const { data } = await supabase().auth.getSession();
    return data.session?.access_token ?? '';
  } catch {
    return '';
  }
}

interface TurnstileApi {
  render(
    element: HTMLElement,
    options: { sitekey: string; callback: (token: string) => void; 'error-callback'?: () => void },
  ): string;
  execute(widgetId: string): void;
}

let turnstileCache: { token: string; at: number } | null = null;
let turnstilePromise: Promise<string> | null = null;

/**
 * A Cloudflare Turnstile token when the deployment configured one
 * (`VITE_TURNSTILE_SITE_KEY` at build time; the matching secret stays on the
 * server). Without a site key this is always '' and no widget is loaded.
 */
function turnstileToken(): Promise<string> {
  const siteKey = import.meta.env.VITE_TURNSTILE_SITE_KEY?.trim();
  if (!siteKey || typeof window === 'undefined' || typeof document === 'undefined') return Promise.resolve('');
  if (turnstileCache && Date.now() - turnstileCache.at < 4 * 60_000) return Promise.resolve(turnstileCache.token);
  turnstilePromise ??= new Promise<string>((resolve) => {
    let settled = false;
    const done = (token: string) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(token);
    };
    const timer = setTimeout(() => done(''), 8000);
    const start = () => {
      const api = (window as unknown as { turnstile?: TurnstileApi }).turnstile;
      if (!api) return done('');
      try {
        const element = document.createElement('div');
        element.style.display = 'none';
        document.body.appendChild(element);
        const widgetId = api.render(element, {
          sitekey: siteKey,
          callback: (token) => {
            turnstileCache = { token, at: Date.now() };
            done(token);
          },
          'error-callback': () => done(''),
        });
        api.execute(widgetId);
      } catch {
        done('');
      }
    };
    if (document.querySelector('script[data-smartresume-turnstile]')) start();
    else {
      const script = document.createElement('script');
      script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      script.dataset.smartresumeTurnstile = '';
      script.onload = start;
      script.onerror = () => done('');
      document.head.appendChild(script);
    }
  }).finally(() => {
    turnstilePromise = null;
  });
  return turnstilePromise;
}

/** Headers every built-in AI call carries: device id, sign-in token, bot-check token. */
async function builtinHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = { 'x-device-id': deviceId() };
  const token = await accessToken();
  if (token) headers.authorization = `Bearer ${token}`;
  const botCheck = await turnstileToken();
  if (botCheck) headers['x-turnstile-token'] = botCheck;
  return headers;
}

export async function builtinStatus(fetcher: Fetcher = fetch): Promise<BuiltinStatus | null> {
  try {
    const response = await fetcher(BUILTIN_URL, { headers: await builtinHeaders(), signal: AbortSignal.timeout(8000) });
    // A static host answers with a 404 or the app's own HTML page.
    if (!response.ok || !response.headers.get('content-type')?.includes('application/json')) return null;
    const body = (await response.json()) as Omit<BuiltinStatus, 'service'> & { service?: string; available?: boolean };
    const service = body.service === 'cloudflare' || body.service === 'gemini' ? body.service : 'unknown';
    return body.available
      ? { service, remaining: body.remaining, limit: body.limit, resetsAt: body.resetsAt, plan: body.plan, credits: body.credits }
      : null;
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
      headers: { 'content-type': 'application/json', ...(await builtinHeaders()) },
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
