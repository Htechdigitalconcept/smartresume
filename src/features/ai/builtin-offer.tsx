import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Callout } from '@/components/ui/card';
import { SERVICES } from '@/lib/ai/builtin';
import { loadAiSettings, saveAiSettings } from '@/lib/ai/settings';
import { errorMessage } from '@/lib/utils';
import { usePremiumGate } from '@/hooks/use-premium-gate';
import { useBuiltinStatus } from './use-ai';

const settingsLink = (
  <Link to="/settings" className="font-medium text-brand-700 underline">
    Settings
  </Link>
);

/**
 * For screens where no AI is switched on: one click for the free built-in AI, saying what
 * it sends and where. Where it isn't deployed, `fallback` is shown instead.
 */
export function BuiltinOffer({ onEnabled, fallback }: { onEnabled?: () => void; fallback?: ReactNode }) {
  const status = useBuiltinStatus();
  const premiumGate = usePremiumGate({
    message: 'Built-in AI is a Premium perk — free with a free sign-in while Premium launches. Bringing your own API key in Settings stays free.',
  });
  if (status === undefined) return null;
  if (status === null) {
    if (fallback !== undefined) return fallback;
    return <p className="text-xs text-slate-500">For richer suggestions, connect an AI provider (including free and local options) in {settingsLink}.</p>;
  }

  const enable = async () => {
    if (premiumGate(true)) return;
    try {
      await saveAiSettings({ ...(await loadAiSettings()), provider: 'builtin' });
      toast.success('Built-in AI is on. You can change this in Settings.');
      onEnabled?.();
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  return (
    <Callout
      tone="info"
      title="Built-in AI is available"
      action={
        <Button size="sm" variant="primary" onClick={() => void enable()}>
          Use built-in AI
        </Button>
      }
    >
      The text needed for each suggestion (never your name or contact details) is sent to {SERVICES[status.service].name}.{' '}
      {SERVICES[status.service].privacy}{' '}
      {status.credits !== undefined
        ? `Premium includes ${status.limit} AI credits a month — ${status.credits} left this month.`
        : `You get ${status.limit} requests a day.`}
    </Callout>
  );
}
