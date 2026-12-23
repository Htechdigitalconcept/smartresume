/**
 * Browser-side clients for the supported AI providers. Keys are the user's own and are
 * sent only to the provider they chose. 'builtin' is the site's own free AI (builtin.ts).
 */

export const PROVIDER_IDS = ['builtin', 'gemini', 'groq', 'openrouter', 'openai', 'anthropic', 'ollama', 'custom'] as const;
export type ProviderId = (typeof PROVIDER_IDS)[number];

export interface ProviderConfig {
  apiKey: string;
  model: string;
  baseUrl: string;
}

export interface ProviderInfo {
  id: ProviderId;
  label: string;
  keyRequired: boolean;
  keyUrl?: string;
  baseUrl: string;
  editableBaseUrl?: boolean;
  defaultModel: string;
  models: string[];
  cost: string;
  privacy: string;
}

export const PROVIDERS: Record<ProviderId, ProviderInfo> = {
  builtin: {
    id: 'builtin',
    label: 'Built-in AI (free)',
    keyRequired: false,
    baseUrl: '',
    defaultModel: 'Gemma 4',
    models: [],
    cost: 'Free. Everyone using this site shares a daily allowance, so each device gets a limited number of requests a day.',
    privacy:
      'The text needed for each suggestion is processed by Cloudflare’s AI service, which says it does not store it or train on it. Your name and contact details are not sent.',
  },
  gemini: {
    id: 'gemini',
    label: 'Google Gemini',
    keyRequired: true,
    keyUrl: 'https://aistudio.google.com/apikey',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    defaultModel: 'gemini-3.8-flash',
    models: ['gemini-3.8-flash', 'gemini-4-hydrogen', 'gemini-3.6-flash', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'],
    cost: 'Has a free tier with rate limits; paid tiers exist. Limits are shown in Google AI Studio.',
    privacy:
      'On the free tier Google may use your text to improve its products and human reviewers may read it. Google advises against sending personal data on the free tier, and apps offered to people in the EEA, Switzerland or the UK must use paid services.',
  },
  groq: {
    id: 'groq',
    label: 'Groq',
    keyRequired: true,
    keyUrl: 'https://console.groq.com/keys',
    baseUrl: 'https://api.groq.com/openai/v1',
    defaultModel: 'openai/gpt-oss-120b',
    models: ['openai/gpt-oss-120b', 'openai/gpt-oss-20b'],
    cost: 'Has a free tier with tight per-minute token limits.',
    privacy: 'Check Groq’s data policy before sending personal information.',
  },
  openrouter: {
    id: 'openrouter',
    label: 'OpenRouter',
    keyRequired: true,
    keyUrl: 'https://openrouter.ai/settings/keys',
    baseUrl: 'https://openrouter.ai/api/v1',
    defaultModel: 'openrouter/free',
    models: ['openrouter/free'],
    cost: '“openrouter/free” routes to free models, limited to a small number of requests per day. Other models are paid.',
    privacy: 'Requests are forwarded to third-party model hosts; some free hosts may train on prompts.',
  },
  openai: {
    id: 'openai',
    label: 'OpenAI',
    keyRequired: true,
    keyUrl: 'https://platform.openai.com/api-keys',
    baseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-6-luna',
    models: ['gpt-6-luna', 'gpt-6.1-terra', 'gpt-6.2-sol'],
    cost: 'Paid API only; there is no free model.',
    privacy: 'Review OpenAI’s API data usage policy.',
  },
  anthropic: {
    id: 'anthropic',
    label: 'Anthropic Claude',
    keyRequired: true,
    keyUrl: 'https://console.anthropic.com/settings/keys',
    baseUrl: 'https://api.anthropic.com/v1',
    defaultModel: 'claude-haiku-5-5',
    models: ['claude-haiku-5-5', 'claude-sonnet-5-6', 'claude-opus-5-6'],
    cost: 'Paid API only.',
    privacy: 'Review Anthropic’s commercial data policy.',
  },
  ollama: {
    id: 'ollama',
    label: 'Ollama (on your computer)',
    keyRequired: false,
    baseUrl: 'http://localhost:11434',
    editableBaseUrl: true,
    defaultModel: '',
    models: [],
    cost: 'Free and open source; uses your own hardware.',
    privacy: 'Text is processed on your computer and never leaves it.',
  },
  custom: {
    id: 'custom',
    label: 'Other OpenAI-compatible API',
    keyRequired: false,
    baseUrl: '',
    editableBaseUrl: true,
    defaultModel: '',
    models: [],
    cost: 'Depends on the service.',
    privacy: 'Depends on the service — check its data policy.',
  },
};

export type AiErrorKind = 'config' | 'auth' | 'rate-limit' | 'not-found' | 'network' | 'blocked' | 'bad-response' | 'server';

export class AiError extends Error {
  constructor(
    readonly kind: AiErrorKind,
    message: string,
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.name = 'AiError';
  }
}

export interface CompletionRequest {
  system: string;
  prompt: string;
  /** ask the provider for a JSON object where supported */
  json?: boolean;
  signal?: AbortSignal;
  maxTokens?: number;
}

export type Fetcher = typeof fetch;

export const baseUrlFor = (id: ProviderId, config: ProviderConfig) => (config.baseUrl.trim() || PROVIDERS[id].baseUrl).replace(/\/+$/, '');

export function checkConfig(id: ProviderId, config: ProviderConfig) {
  const info = PROVIDERS[id];
  if (info.keyRequired && !config.apiKey.trim()) throw new AiError('config', `Add your ${info.label} API key in Settings.`);
  if (!baseUrlFor(id, config)) throw new AiError('config', 'Enter the API base URL in Settings.');
  if (!(config.model || info.defaultModel).trim()) throw new AiError('config', `Choose a model for ${info.label} in Settings.`);
}

const TIMEOUT_MS = 90_000;

function withTimeout(signal?: AbortSignal) {
  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  return signal ? AbortSignal.any([signal, timeout]) : timeout;
}

async function request(fetcher: Fetcher, url: string, init: RequestInit, id: ProviderId): Promise<unknown> {
  const label = PROVIDERS[id].label;
  let response: Response;
  try {
    response = await fetcher(url, init);
  } catch (error) {
    if ((error as Error).name === 'AbortError') throw error;
    if ((error as Error).name === 'TimeoutError') throw new AiError('network', `${label} took too long to respond.`, { cause: error });
    const hint =
      id === 'ollama'
        ? 'Is Ollama running? If this site is not on localhost, set OLLAMA_ORIGINS to allow it.'
        : 'Check your internet connection. The provider may also be blocking requests from browsers.';
    throw new AiError('network', `Could not reach ${label}. ${hint}`, { cause: error });
  }
  const text = await response.text();
  let body: unknown;
  try {
    body = text ? JSON.parse(text) : {};
  } catch {
    body = { raw: text };
  }
  if (response.ok) return body;

  const detail = errorDetail(body);
  if (response.status === 401 || response.status === 403 || /api[_ ]?key (not valid|invalid)/i.test(detail)) {
    throw new AiError('auth', `${label} rejected the API key. ${detail}`.trim());
  }
  if (response.status === 404) throw new AiError('not-found', `${label} could not find that model or address. ${detail}`.trim());
  if (response.status === 429) throw new AiError('rate-limit', `${label} rate limit reached. Wait a little, or use the rule-based assistant. ${detail}`.trim());
  if (response.status >= 500) throw new AiError('server', `${label} had a server problem (${response.status}). Try again.`);
  throw new AiError('bad-response', `${label} refused the request (${response.status}). ${detail}`.trim());
}

function errorDetail(body: unknown): string {
  const b = body as { error?: { message?: string } | string; message?: string };
  const message = typeof b?.error === 'string' ? b.error : (b?.error?.message ?? b?.message ?? '');
  return message.slice(0, 300);
}

type Json = Record<string, unknown>;

export async function complete(id: ProviderId, config: ProviderConfig, req: CompletionRequest, fetcher: Fetcher = fetch): Promise<string> {
  // The built-in AI takes a task and its inputs rather than a prompt (see runTask).
  if (id === 'builtin') throw new AiError('config', 'Choose your own provider for free-form requests.');
  checkConfig(id, config);
  const base = baseUrlFor(id, config);
  const model = (config.model || PROVIDERS[id].defaultModel).trim();
  const key = config.apiKey.trim();
  const signal = withTimeout(req.signal);
  // Current Claude and GPT models think before answering and count that against the
  // limit, so give them headroom. Free tiers elsewhere reject large limits.
  const maxTokens = req.maxTokens ?? (id === 'anthropic' || id === 'openai' ? 16_000 : 4096);
  const post = (url: string, headers: Record<string, string>, body: Json) =>
    request(fetcher, url, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body), signal }, id);
  const messages = [
    { role: 'system', content: req.system },
    { role: 'user', content: req.prompt },
  ];

  let text: string | undefined;
  if (id === 'gemini') {
    const data = (await post(`${base}/models/${encodeURIComponent(model.replace(/^models\//, ''))}:generateContent`, { 'x-goog-api-key': key }, {
      system_instruction: { parts: [{ text: req.system }] },
      contents: [{ role: 'user', parts: [{ text: req.prompt }] }],
      generationConfig: { maxOutputTokens: Math.max(maxTokens, 8192), ...(req.json ? { responseMimeType: 'application/json' } : {}) },
    })) as { candidates?: { finishReason?: string; content?: { parts?: { text?: string; thought?: boolean }[] } }[]; promptFeedback?: { blockReason?: string } };
    if (data.promptFeedback?.blockReason) throw new AiError('blocked', `Gemini blocked the request (${data.promptFeedback.blockReason}).`);
    const candidate = data.candidates?.[0];
    text = candidate?.content?.parts?.filter((p) => !p.thought).map((p) => p.text ?? '').join('');
    if (candidate?.finishReason === 'MAX_TOKENS') throw new AiError('bad-response', 'The answer was cut off. Try fewer bullets at once.');
    if (!text && candidate?.finishReason && candidate.finishReason !== 'STOP') {
      throw new AiError('blocked', `Gemini did not answer (${candidate.finishReason}).`);
    }
  } else if (id === 'anthropic') {
    const data = (await post(`${base}/messages`, {
      'x-api-key': key,
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true',
    }, { model, max_tokens: maxTokens, system: req.system, messages: [{ role: 'user', content: req.prompt }] })) as {
      content?: { type: string; text?: string }[];
      stop_reason?: string;
    };
    if (data.stop_reason === 'max_tokens') throw new AiError('bad-response', 'The answer was cut off. Try fewer bullets at once.');
    text = data.content?.filter((c) => c.type === 'text').map((c) => c.text).join('');
  } else if (id === 'ollama') {
    const data = (await post(`${base}/api/chat`, {}, { model, messages, stream: false, ...(req.json ? { format: 'json' } : {}) })) as {
      message?: { content?: string };
    };
    text = data.message?.content;
  } else {
    const headers: Record<string, string> = key ? { authorization: `Bearer ${key}` } : {};
    const limit = id === 'openai' ? { max_completion_tokens: maxTokens } : { max_tokens: maxTokens };
    const jsonMode = req.json && (id === 'openai' || id === 'groq') ? { response_format: { type: 'json_object' } } : {};
    const data = (await post(`${base}/chat/completions`, headers, { model, messages, ...limit, ...jsonMode })) as {
      choices?: { message?: { content?: string }; finish_reason?: string }[];
      error?: { message?: string };
    };
    if (data.error) throw new AiError('server', data.error.message ?? 'The provider returned an error.');
    if (data.choices?.[0]?.finish_reason === 'length') throw new AiError('bad-response', 'The answer was cut off. Try fewer bullets at once.');
    text = data.choices?.[0]?.message?.content;
  }

  if (!text?.trim()) throw new AiError('bad-response', `${PROVIDERS[id].label} returned an empty answer.`);
  return text;
}

/** Models available to this key; also used as the "test connection" check. */
export async function listModels(id: ProviderId, config: ProviderConfig, fetcher: Fetcher = fetch): Promise<string[]> {
  const info = PROVIDERS[id];
  if (info.keyRequired && !config.apiKey.trim()) throw new AiError('config', `Add your ${info.label} API key first.`);
  const base = baseUrlFor(id, config);
  if (!base) throw new AiError('config', 'Enter the API base URL first.');
  const key = config.apiKey.trim();
  const get = (url: string, headers: Record<string, string> = {}) => request(fetcher, url, { headers, signal: withTimeout() }, id);

  if (id === 'gemini') {
    const data = (await get(`${base}/models?pageSize=200`, { 'x-goog-api-key': key })) as {
      models?: { name: string; supportedGenerationMethods?: string[] }[];
    };
    return (data.models ?? [])
      .filter((m) => m.supportedGenerationMethods?.includes('generateContent'))
      .map((m) => m.name.replace(/^models\//, ''));
  }
  if (id === 'ollama') {
    const data = (await get(`${base}/api/tags`)) as { models?: { name: string }[] };
    return (data.models ?? []).map((m) => m.name);
  }
  const headers: Record<string, string> =
    id === 'anthropic'
      ? { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' }
      : key
        ? { authorization: `Bearer ${key}` }
        : {};
  // OpenRouter lists models publicly, so check the key separately.
  if (id === 'openrouter') await get(`${base}/key`, headers);
  const data = (await get(`${base}/models`, headers)) as { data?: { id: string }[] };
  return (data.data ?? []).map((m) => m.id);
}
