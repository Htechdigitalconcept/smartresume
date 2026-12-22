import { useStored } from '@/hooks/use-stored';
import { activeProvider, loadAiSettings } from '@/lib/ai/settings';
import { PROVIDERS } from '@/lib/ai/providers';

export function useAiProvider() {
  const { data, loading } = useStored(['settings'], loadAiSettings);
  const active = activeProvider(data);
  return {
    loading,
    active,
    label: active ? `${PROVIDERS[active.id].label} · ${active.config.model || PROVIDERS[active.id].defaultModel}` : 'Rule-based assistant',
  };
}
