import { Eye, EyeOff, PlugZap, Sparkles } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Callout, Card, CardBody, CardHeader } from '@/components/ui/card';
import { Field, Input, Select, Switch } from '@/components/ui/form';
import { useBuiltinStatus } from '@/features/ai/use-ai';
import { usePremiumGate } from '@/hooks/use-premium-gate';
import { useSync } from '@/hooks/use-sync';
import { isLockedPremium } from '@/lib/templates/registry';
import { clockTime, SERVICES } from '@/lib/ai/builtin';
import { AiError, listModels, PROVIDER_IDS, PROVIDERS, type ProviderId } from '@/lib/ai/providers';
import { configFor, saveAiSettings, type AiSettings } from '@/lib/ai/settings';
import { debounce, errorMessage, plural } from '@/lib/utils';

export function AiSettingsCard({ initial }: { initial: AiSettings }) {
  const [settings, setSettings] = useState(initial);
  const [showKey, setShowKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [models, setModels] = useState<string[] | null>(null);
  const [testError, setTestError] = useState('');
  const builtin = useBuiltinStatus();
  const sync = useSync();
  const builtinLocked = isLockedPremium(true, sync.enabled, sync.email);
  const premiumGate = usePremiumGate({
    message: 'Built-in AI is a Premium perk — free with a free sign-in while Premium launches. Bringing your own API key stays free.',
  });

  const id = settings.provider === 'none' ? null : settings.provider;
  const info = id ? PROVIDERS[id] : null;
  const config = id ? configFor(settings, id) : null;

  // Writes are debounced: typing a key or model used to hit IndexedDB on every
  // keystroke. The flush on unmount keeps a last-second change from being lost.
  const [save] = useState(() => debounce((next: AiSettings) => void saveAiSettings(next).catch((e) => toast.error(errorMessage(e))), 400));
  useEffect(() => () => save.flush(), [save]);

  const persist = (next: AiSettings) => {
    setSettings(next);
    save(next);
  };
  const patch = (value: Partial<NonNullable<typeof config>>) => {
    if (!id || !config) return;
    persist({ ...settings, configs: { ...settings.configs, [id]: { ...config, ...value } } });
  };

  const test = async () => {
    if (!id || !config) return;
    setTesting(true);
    setTestError('');
    setModels(null);
    try {
      const list = await listModels(id, config);
      setModels(list);
      if (list.length && !config.model && !info!.defaultModel) patch({ model: list[0]! });
      toast.success(`Connected. ${plural(list.length, 'model')} available.`);
    } catch (error) {
      setTestError(error instanceof AiError ? error.message : errorMessage(error));
    } finally {
      setTesting(false);
    }
  };

  const suggestions = [...new Set([...(models ?? []), ...(info?.models ?? [])])];
  const model = config?.model || info?.defaultModel || '';
  const unknownModel = Boolean(models && model && !models.includes(model));

  return (
    <Card>
      <CardHeader
        icon={Sparkles}
        title="AI writing assistant"
        description="Optional. Without it, SmartResume uses its built-in rules, which work offline and never send your text anywhere."
      />
      <CardBody className="space-y-4">
        <Field label="Provider">
          {(a11y) => (
            <Select
              {...a11y}
              value={settings.provider}
              onChange={(e) => {
                const provider = e.target.value as AiSettings['provider'];
                if (provider === 'builtin' && premiumGate(true)) return;
                setModels(null);
                setTestError('');
                persist({ ...settings, provider });
              }}
            >
              <option value="none">Built-in rules only (no AI)</option>
              {PROVIDER_IDS.filter((p) => p !== 'builtin' || builtin || settings.provider === 'builtin').map((p: ProviderId) => (
                <option key={p} value={p}>
                  {PROVIDERS[p].label}
                </option>
              ))}
            </Select>
          )}
        </Field>
        {builtinLocked && (
          <p className="text-xs text-slate-500">
            The hosted built-in AI is Premium — free with a free sign-in while Premium launches. Bringing your own API key stays free.
          </p>
        )}

        {info && (
          <Callout tone="info" title="Cost and privacy">
            <p>{info.cost}</p>
            <p>
              {info.privacy}
              {id === 'builtin' && ` It goes to ${SERVICES[builtin?.service ?? 'unknown'].name}. ${SERVICES[builtin?.service ?? 'unknown'].privacy}`}
            </p>
          </Callout>
        )}
        {id === 'builtin' && builtin !== undefined && (
          <p className="text-sm text-slate-600" role="status">
            {builtin
              ? `${builtin.remaining} of ${builtin.limit} requests left on this device today. They renew at ${clockTime(builtin.resetsAt)}.`
              : 'The built-in AI can’t be reached from here right now. The built-in rules still work.'}
          </p>
        )}

        {info && config && id && id !== 'builtin' && (
          <>
            {info.editableBaseUrl && (
              <Field
                label="Server address"
                hint={
                  id === 'ollama'
                    ? 'Install Ollama, run a model, and allow this site with the OLLAMA_ORIGINS setting.'
                    : 'The address that ends before /chat/completions, e.g. https://api.example.com/v1'
                }
              >
                {(a11y) => <Input {...a11y} value={config.baseUrl} placeholder={info.baseUrl || 'https://…'} onChange={(e) => patch({ baseUrl: e.target.value })} />}
              </Field>
            )}
            {(info.keyRequired || id === 'custom') && (
              <Field
                label="API key"
                hint={
                  info.keyUrl ? (
                    <>
                      Create one at{' '}
                      <a href={info.keyUrl} target="_blank" rel="noreferrer noopener" className="font-medium text-brand-700 underline">
                        {new URL(info.keyUrl).host}
                      </a>
                      . It stays in this browser and is sent only to {info.label}.
                    </>
                  ) : (
                    'Leave empty if your server needs none.'
                  )
                }
              >
                {(a11y) => (
                  <div className="flex gap-2">
                    <Input
                      {...a11y}
                      type={showKey ? 'text' : 'password'}
                      autoComplete="off"
                      spellCheck={false}
                      value={config.apiKey}
                      onChange={(e) => patch({ apiKey: e.target.value.trim() })}
                    />
                    <Button size="icon" aria-label={showKey ? 'Hide key' : 'Show key'} onClick={() => setShowKey(!showKey)}>
                      {showKey ? <EyeOff /> : <Eye />}
                    </Button>
                  </div>
                )}
              </Field>
            )}
            <Field
              label="Model"
              error={unknownModel ? 'Your account does not list this model. Pick one from the list.' : undefined}
              hint={models ? 'Pick any model from your account.' : 'Test the connection to see the models your account can use.'}
            >
              {(a11y) => (
                <>
                  <Input {...a11y} list={`models-${id}`} value={config.model} placeholder={info.defaultModel || 'Model name'} onChange={(e) => patch({ model: e.target.value.trim() })} />
                  <datalist id={`models-${id}`}>
                    {suggestions.map((m) => (
                      <option key={m} value={m} />
                    ))}
                  </datalist>
                </>
              )}
            </Field>
            {models && models.length > 0 && (
              <Select aria-label="Choose from your models" value="" onChange={(e) => e.target.value && patch({ model: e.target.value })}>
                <option value="">Choose from {plural(models.length, 'available model')}…</option>
                {models.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </Select>
            )}
            {info.keyRequired && (
              <Switch
                label="Remember the key on this device"
                description="Turn off to keep it only until this tab is closed."
                checked={settings.rememberKeys}
                onCheckedChange={(rememberKeys) => persist({ ...settings, rememberKeys })}
              />
            )}
            {testError && <Callout tone="error">{testError}</Callout>}
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" loading={testing} onClick={() => void test()}>
                {!testing && <PlugZap />} Test connection
              </Button>
              {(config.apiKey || settings.configs[id]) && (
                <Button
                  variant="ghost"
                  onClick={() => {
                    const configs = { ...settings.configs };
                    delete configs[id];
                    setModels(null);
                    persist({ ...settings, configs });
                    toast.success(`${info.label} settings removed`);
                  }}
                >
                  Remove key and settings
                </Button>
              )}
            </div>
          </>
        )}
      </CardBody>
    </Card>
  );
}
