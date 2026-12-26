/**
 * Google Identity Services (GIS) loader.
 *
 * Loading Google's official client lets the sign-in popup render Google's own button and
 * run the account picker on THIS site's domain, branded with the OAuth consent screen
 * (app name + logo). The classic redirect flow instead sends the browser to the Supabase
 * project domain first, where Google greets the user with
 * "Sign in to <project-ref>.supabase.co". GIS removes that: the ID token comes straight
 * to this page and is exchanged with Supabase via signInWithIdToken.
 *
 * Every failure path resolves `false` rather than throwing, so callers can quietly fall
 * back to the redirect flow (blocked script, ad-blocker, offline, CSP, …).
 */

export interface GoogleCredentialResponse {
  credential: string;
  select_by?: string;
}

interface GoogleInitializeOptions {
  client_id: string;
  callback: (response: GoogleCredentialResponse) => void;
  nonce?: string;
  auto_select?: boolean;
  cancel_on_tap_outside?: boolean;
}

interface GoogleRenderButtonOptions {
  type?: 'standard' | 'icon';
  theme?: 'outline' | 'filled_blue' | 'filled_black';
  size?: 'large' | 'medium' | 'small';
  text?: 'signin_with' | 'signup_with' | 'continue_with' | 'signin';
  shape?: 'rectangular' | 'pill' | 'circle' | 'square';
  width?: number;
  logo_alignment?: 'left' | 'center';
}

export interface GoogleAccountsId {
  initialize: (options: GoogleInitializeOptions) => void;
  renderButton: (parent: HTMLElement, options: GoogleRenderButtonOptions) => void;
}

declare global {
  interface Window {
    google?: { accounts: { id: GoogleAccountsId } };
  }
}

const SDK_URL = 'https://accounts.google.com/gsi/client';
const LOAD_TIMEOUT_MS = 8_000;

let sdkPromise: Promise<boolean> | null = null;

const ready = () => Boolean(window.google?.accounts?.id);

/** Loads the GIS script once; resolves true when `google.accounts.id` is usable. */
export function loadGoogleSdk(): Promise<boolean> {
  if (typeof window === 'undefined' || typeof document === 'undefined') return Promise.resolve(false);
  if (ready()) return Promise.resolve(true);
  sdkPromise ??= new Promise<boolean>((resolve) => {
    const script = document.createElement('script');
    script.src = SDK_URL;
    script.async = true;
    const finish = (ok: boolean) => {
      window.clearTimeout(timer);
      script.removeEventListener('load', onLoad);
      script.removeEventListener('error', onError);
      resolve(ok && ready());
    };
    const onLoad = () => finish(true);
    const onError = () => finish(false);
    const timer = window.setTimeout(() => finish(false), LOAD_TIMEOUT_MS);
    script.addEventListener('load', onLoad);
    script.addEventListener('error', onError);
    document.head.appendChild(script);
  });
  return sdkPromise;
}

/** A fresh random nonce (raw value goes to Supabase; Google only ever sees its SHA-256). */
export function newNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** SHA-256 hex digest for the nonce; undefined when WebCrypto is unavailable (old browser, insecure origin). */
export async function sha256Hex(input: string): Promise<string | undefined> {
  try {
    if (!crypto?.subtle) return undefined;
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
    return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
  } catch {
    return undefined;
  }
}
