import { useEffect, useMemo, useState } from 'react';
import { useStored } from '@/hooks/use-stored';
import { useSync } from '@/hooks/use-sync';
import { builtinStatus, SERVICES, type BuiltinStatus } from '@/lib/ai/builtin';
import { PROVIDERS } from '@/lib/ai/providers';
import { activeProvider, loadAiSettings } from '@/lib/ai/settings';
import { isLockedPremium } from '@/lib/templates/registry';

export function useAiProvider() {
  const { data, loading } = useStored(['settings'], loadAiSettings);
  const sync = useSync();
  // The hosted built-in AI runs on our API spend, so it is a Premium perk
  // (free with a sign-in while Premium launches). When locked, fall back to
  // the rule-based assistant exactly as if no provider were chosen; bringing
  // your own API key is never gated.
  const builtinLocked = isLockedPremium(true, sync.enabled, sync.email);
  // Kept stable between renders: effects that call the AI depend on it.
  const configured = useMemo(() => activeProvider(data), [data]);
  const active = configured?.id === 'builtin' && builtinLocked ? null : configured;
  const builtin = useBuiltinStatus(active?.id === 'builtin');
  const model = active && active.id !== 'builtin' ? active.config.model || PROVIDERS[active.id].defaultModel : '';
  return {
    loading,
    active,
    builtinLocked,
    label: active ? [PROVIDERS[active.id].label, model].filter(Boolean).join(' · ') : 'Rule-based assistant',
    /** Who receives the text, to name before anything is sent. */
    sentTo: !active ? '' : active.id === 'builtin' ? SERVICES[builtin?.service ?? 'unknown'].name : PROVIDERS[active.id].label,
  };
}

/** `undefined` while checking; `null` where the built-in AI is not deployed. */
export function useBuiltinStatus(enabled = true): BuiltinStatus | null | undefined {
  const [status, setStatus] = useState<BuiltinStatus | null>();
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    void builtinStatus().then((next) => live && setStatus(next));
    return () => {
      live = false;
    };
  }, [enabled]);
  return status;
}
