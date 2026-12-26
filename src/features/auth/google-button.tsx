import { useEffect, useRef, useState } from 'react';
import { googleClientId } from '@/lib/sync/config';
import { signInWithGoogleToken } from '@/lib/sync/controller';
import { loadGoogleSdk, newNonce, sha256Hex } from '@/lib/sync/google-gsi';
import { errorMessage } from '@/lib/utils';

/**
 * Google's own "Continue with Google" button, rendered inside the sign-in popup.
 * Clicking it opens the account picker on this site's domain, branded with the OAuth
 * consent screen (app name + logo) — no trip through the Supabase project domain.
 *
 * Any failure while loading Google's script calls `onUnavailable`, and the popup falls
 * back to the classic redirect-flow button. A failed token exchange reports via
 * `onError` and leaves the Google button in place for a retry.
 */
export function GoogleButton({
  onUnavailable,
  onError,
  onDone,
}: {
  onUnavailable: () => void;
  onError: (message: string) => void;
  onDone: () => void;
}) {
  const slot = useRef<HTMLDivElement>(null);
  const [exchanging, setExchanging] = useState(false);
  const callbacks = useRef({ onError, onDone });
  useEffect(() => {
    callbacks.current = { onError, onDone };
  });

  useEffect(() => {
    let cancelled = false;
    if (!googleClientId) {
      onUnavailable();
      return;
    }
    void (async () => {
      const loaded = await loadGoogleSdk();
      const el = slot.current;
      if (cancelled) return;
      if (!loaded || !el || !window.google?.accounts?.id) {
        onUnavailable();
        return;
      }
      const rawNonce = newNonce();
      const hashedNonce = await sha256Hex(rawNonce);
      if (cancelled || !slot.current) return;
      try {
        window.google.accounts.id.initialize({
          client_id: googleClientId,
          nonce: hashedNonce,
          auto_select: false,
          cancel_on_tap_outside: true,
          callback: (response) => {
            setExchanging(true);
            void (async () => {
              try {
                await signInWithGoogleToken(response.credential, hashedNonce ? rawNonce : undefined);
                callbacks.current.onDone();
              } catch (caught) {
                callbacks.current.onError(errorMessage(caught));
              } finally {
                setExchanging(false);
              }
            })();
          },
        });
        window.google.accounts.id.renderButton(slot.current, {
          type: 'standard',
          theme: 'outline',
          size: 'large',
          text: 'continue_with',
          shape: 'pill',
          width: Math.min(400, Math.max(240, slot.current.clientWidth || 320)),
        });
      } catch {
        onUnavailable();
      }
    })();
    return () => {
      cancelled = true;
    };
    // onUnavailable is a stable parent setter in practice; re-running would re-render the button.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="space-y-2">
      <div ref={slot} className="flex justify-center [&>div]:max-w-full" />
      {exchanging && <p className="text-center text-[13px] text-slate-500">Signing you in with Google…</p>}
    </div>
  );
}
