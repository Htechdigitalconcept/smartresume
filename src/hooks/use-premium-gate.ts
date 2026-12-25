import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { useAuthDialog } from '@/features/auth/auth-dialog';
import { isLockedPremium } from '@/lib/templates/registry';
import { useSync } from './use-sync';

/**
 * Guard for premium templates: returns true (and explains) when the choice
 * needs a sign-in first, false when it may proceed. Signing in is free and
 * also syncs the user's work across devices, which is the real prize.
 */
export function usePremiumGate(): (premium: boolean | undefined) => boolean {
  const sync = useSync();
  const navigate = useNavigate();
  const auth = useAuthDialog();
  return (premium: boolean | undefined) => {
    if (!isLockedPremium(premium, sync.enabled, sync.email)) return false;
    toast.warning('Premium templates are free with a free sign-in — it also backs up and syncs your work across devices.', {
      duration: 7000,
      action: { label: 'Sign in', onClick: () => (auth ? auth.openAuth('signup') : navigate('/settings#sync')) },
    });
    return true;
  };
}
