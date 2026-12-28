/**
 * AI configuration. Keys live only in this browser: in IndexedDB when "remember" is on,
 * otherwise in sessionStorage (cleared when the tab closes). They are never bundled,
 * exported in backups or synced.
 */
import { z } from 'zod';
import { readSetting, writeSetting } from '@/lib/storage/settings';
import { PROVIDER_IDS, PROVIDERS, type ProviderConfig, type ProviderId } from './providers';

const SESSION_KEY = 'smartresume:ai-keys';

const configSchema = z.object({
  apiKey: z.string().default(''),
  model: z.string().default(''),
  baseUrl: z.string().default(''),
});

export const aiSettingsSchema = z.object({
  provider: z.enum(['none', ...PROVIDER_IDS]).default('none'),
  configs: z.partialRecord(z.enum(PROVIDER_IDS), configSchema).default({}),
  // Opt-in: a key stays only for this tab session until the user asks to remember it.
  rememberKeys: z.boolean().default(false),
});
export type AiSettings = z.infer<typeof aiSettingsSchema>;

export const emptyConfig = (id: ProviderId): ProviderConfig => ({ apiKey: '', model: PROVIDERS[id].defaultModel, baseUrl: '' });

export const configFor = (settings: AiSettings, id: ProviderId): ProviderConfig => ({ ...emptyConfig(id), ...settings.configs[id] });

function sessionKeys(): Partial<Record<ProviderId, string>> {
  try {
    return JSON.parse(globalThis.sessionStorage?.getItem(SESSION_KEY) ?? '{}');
  } catch {
    return {};
  }
}

export async function loadAiSettings(): Promise<AiSettings> {
  const settings = await readSetting('ai', aiSettingsSchema, () => aiSettingsSchema.parse({}));
  if (!settings.rememberKeys) {
    for (const [id, apiKey] of Object.entries(sessionKeys())) {
      settings.configs[id as ProviderId] = { ...configFor(settings, id as ProviderId), apiKey: apiKey! };
    }
  }
  return settings;
}

export async function saveAiSettings(settings: AiSettings) {
  const value = structuredClone(aiSettingsSchema.parse(settings));
  if (value.rememberKeys) globalThis.sessionStorage?.removeItem(SESSION_KEY);
  else {
    const keys: Record<string, string> = {};
    for (const [id, config] of Object.entries(value.configs)) {
      if (config?.apiKey) keys[id] = config.apiKey;
      if (config) config.apiKey = '';
    }
    globalThis.sessionStorage?.setItem(SESSION_KEY, JSON.stringify(keys));
  }
  await writeSetting('ai', value);
}

export interface ActiveProvider {
  id: ProviderId;
  config: ProviderConfig;
}

/** The provider to use, or null when the app should use the rule-based assistant. */
export function activeProvider(settings: AiSettings | undefined): ActiveProvider | null {
  if (!settings || settings.provider === 'none') return null;
  const config = configFor(settings, settings.provider);
  const info = PROVIDERS[settings.provider];
  if (info.keyRequired && !config.apiKey) return null;
  if (!config.model && !info.defaultModel) return null;
  return { id: settings.provider, config };
}
