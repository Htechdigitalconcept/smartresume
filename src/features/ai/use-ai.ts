import { useEffect, useMemo, useState } from 'react';
import { useStored } from '@/hooks/use-stored';
import { builtinStatus, type BuiltinStatus } from '@/lib/ai/builtin';
import { PROVIDERS } from '@/lib/ai/providers';
import { activeProvider, loadAiSettings } from '@/lib/ai/settings';

export function useAiProvider() {
  const { data, loading } = useStored(['settings'], loadAiSettings);
  // Kept stable between renders: effects that call the AI depend on it.
  const active = useMemo(() => activeProvider(data), [data]);
  const model = active && active.id !== 'builtin' ? active.config.model || PROVIDERS[active.id].defaultModel : '';
  return {
    loading,
    active,
    label: active ? [PROVIDERS[active.id].label, model].filter(Boolean).join(' · ') : 'Rule-based assistant',
  };
}

/** `undefined` while checking; `null` where the built-in AI is not deployed. */
export function useBuiltinStatus(refreshKey: unknown = 0): BuiltinStatus | null | undefined {
  const [status, setStatus] = useState<BuiltinStatus | null>();
  useEffect(() => {
    let live = true;
    void builtinStatus().then((next) => live && setStatus(next));
    return () => {
      live = false;
    };
  }, [refreshKey]);
  return status;
}
