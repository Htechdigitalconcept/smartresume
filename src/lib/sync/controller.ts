/**
 * Owns the signed-in session and decides when to sync: after sign-in, a few seconds
 * after local changes, when the connection returns and when the tab is reopened.
 * Nothing here runs, and Supabase is never downloaded, unless the site is configured.
 */
import { nowIso } from '@/lib/model/ids';
import { onChange, type Topic } from '@/lib/storage/events';
import { logActivity } from '@/lib/storage/repo';
import { debounce, errorMessage } from '@/lib/utils';
import { reportInstall } from '../analytics/install';
import { syncConfig } from './config';
import { countLocalDocuments, describeResult, hasPendingChanges, syncDocuments } from './engine';
import { loadSyncMemory, saveSyncMemory } from './memory';

export interface SyncState {
  enabled: boolean;
  /** true once the stored session has been checked */
  ready: boolean;
  email: string | null;
  /** Display name from the identity provider (e.g. Google profile), when available. */
  name: string | null;
  avatarUrl: string | null;
  /** Account creation time (ISO), for welcoming genuinely new members. */
  createdAt: string | null;
  /** When the member finished the new-user onboarding (ISO), from account metadata. */
  onboardedAt: string | null;
  /** When the one-time post-download review prompt was shown to this account (ISO), from account metadata. */
  reviewPromptedAt: string | null;
  status: 'idle' | 'syncing' | 'error' | 'other-account';
  lastSyncedAt: string;
  message: string;
}

let state: SyncState = { enabled: Boolean(syncConfig), ready: false, email: null, name: null, avatarUrl: null, createdAt: null, onboardedAt: null, reviewPromptedAt: null, status: 'idle', lastSyncedAt: '', message: '' };
const listeners = new Set<() => void>();
const set = (patch: Partial<SyncState>) => {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
};
export const getSyncState = () => state;
export const subscribeSync = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

const load = () => import('./supabase');
const DOCUMENT_TOPICS: Topic[] = ['resumes', 'jobs', 'letters'];

let userId: string | null = null;
let running: Promise<void> | null = null;
let changedWhileRunning = false;
let followUps = 0;
const schedule = debounce(() => void syncNow(), 4000);

/** `adopt` confirms that documents left by another account belong in this one. */
export function syncNow({ adopt = false } = {}): Promise<void> {
  if (!userId) return Promise.resolve();
  if (running) return running;
  const id = userId;
  const task = () => run(id, adopt);
  // One tab at a time, so two tabs cannot both copy the same conflict.
  running = (navigator.locks ? navigator.locks.request('smartresume:sync', task) : task()).finally(async () => {
    running = null;
    // Writes made by the sync itself also arrive as changes; only go again if something is unsent.
    if (changedWhileRunning && followUps < 2 && (await hasPendingChanges((await loadSyncMemory()).base))) {
      followUps++;
      schedule();
    } else followUps = 0;
    changedWhileRunning = false;
  });
  return running;
}

async function run(id: string, adopt: boolean) {
  try {
    const memory = await loadSyncMemory();
    const sameAccount = memory.userId === id;
    // On a shared computer, never upload someone else's documents without asking.
    if (memory.userId && !sameAccount && !adopt && (await countLocalDocuments()) > 0) {
      set({ status: 'other-account', message: '' });
      return;
    }
    set({ status: 'syncing', message: '' });
    const { supabase, supabaseStore } = await load();
    const { result, base } = await syncDocuments(supabaseStore(supabase(), id), sameAccount ? memory.base : {});
    const lastSyncedAt = nowIso();
    await saveSyncMemory({ userId: id, lastSyncedAt, base });
    if (result.downloaded || result.removed) await logActivity('sync', `Synced: ${describeResult(result)}`);
    set({ status: 'idle', lastSyncedAt, message: describeResult(result) });
  } catch (error) {
    const message = navigator.onLine ? errorMessage((error as { message?: string }).message ?? error) : 'You are offline. Changes will sync when you reconnect.';
    set({ status: 'error', message });
  }
}

/**
 * The reason a failed sign-in link came back with, if any. Supabase puts it in the query
 * (`?error_description=…#sync`); older implicit flows used the fragment. Check both, query
 * first — a `#sync` fragment would otherwise shadow the real error and fail silently.
 */
function authLinkError(): string | null {
  try {
    const fromSearch = new URLSearchParams(window.location.search).get('error_description');
    const fromHash = new URLSearchParams(window.location.hash.slice(1)).get('error_description');
    return fromSearch || fromHash || null;
  } catch {
    return null;
  }
}

/**
 * Takes the failure out of the address bar once it has been read, so a refresh does not
 * resurrect it. A successful PKCE return's `code` is left alone — the Supabase client
 * consumes and strips that itself.
 */
function stripAuthErrorParams() {
  try {
    if (!window.history?.replaceState) return;
    const url = new URL(window.location.href);
    let touched = false;
    for (const key of ['error', 'error_description']) {
      if (url.searchParams.has(key)) touched = true;
      url.searchParams.delete(key);
    }
    if (url.hash.includes('error=')) {
      touched = true;
      const hashParams = new URLSearchParams(url.hash.slice(1));
      hashParams.delete('error');
      hashParams.delete('error_description');
      const rest = hashParams.toString();
      url.hash = rest ? `#${rest}` : url.pathname.endsWith('/settings') ? '#sync' : '';
    }
    if (touched) window.history.replaceState(null, '', url.toString());
  } catch {
    // Address-bar tidying must never break sign-in.
  }
}

export async function startSync() {
  if (!syncConfig) return;
  // A failed sign-in link comes back with the reason in the address.
  const linkError = authLinkError();
  if (linkError) stripAuthErrorParams();
  try {
    const { supabase } = await load();
    set({ lastSyncedAt: (await loadSyncMemory()).lastSyncedAt, ...(linkError ? { status: 'error', message: linkError } : {}) });
    supabase().auth.onAuthStateChange((_event, session) => {
      const user = session?.user ?? null;
      const changed = (user?.id ?? null) !== userId;
      userId = user?.id ?? null;
      const meta = (user?.user_metadata ?? {}) as Record<string, unknown>;
      const profileName = [meta.full_name, meta.name].find((v): v is string => typeof v === 'string' && v.trim().length > 0)?.trim() ?? null;
      const profileAvatar = [meta.avatar_url, meta.picture].find((v): v is string => typeof v === 'string' && v.length > 0) ?? null;
      const profileCreatedAt = user && typeof user.created_at === 'string' ? user.created_at : null;
      const profileOnboardedAt =
        typeof meta.onboarded_at === 'string' && meta.onboarded_at.length > 0 ? meta.onboarded_at : null;
      const profileReviewPromptedAt =
        typeof meta.review_prompted_at === 'string' && meta.review_prompted_at.length > 0 ? meta.review_prompted_at : null;
      set({
        ready: true,
        email: user?.email ?? null,
        name: user ? profileName : null,
        avatarUrl: user ? profileAvatar : null,
        createdAt: user ? profileCreatedAt : null,
        onboardedAt: user ? profileOnboardedAt : null,
        reviewPromptedAt: user ? profileReviewPromptedAt : null,
        ...(changed && !user ? { status: 'idle', message: '' } : {}),
      });
      // Supabase holds a lock during this callback, so sync on the next tick.
      if (user && changed) {
        setTimeout(() => void syncNow(), 0);
        // Link this anonymous install to the account for the install count.
        void reportInstall(user.id);
      }
    });
    void reportInstall();
  } catch (error) {
    set({ ready: true, status: 'error', message: errorMessage(error) });
    return;
  }
  onChange((topic, fromOtherTab) => {
    if (fromOtherTab || !userId || !DOCUMENT_TOPICS.includes(topic)) return;
    if (running) changedWhileRunning = true;
    else schedule();
  });
  window.addEventListener('online', () => void syncNow());
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && Date.now() - Date.parse(state.lastSyncedAt || '1970') > 60_000) void syncNow();
  });
}

// ───────────────────────────── Account ─────────────────────────────

const friendly = (error: { code?: string; message: string }) =>
  new Error(
    error.code === 'email_address_not_authorized'
      ? 'This site’s built-in email service can only write to its owner. The owner needs to connect an email (SMTP) provider in Supabase before email sign-in works for visitors.'
      : error.code === 'over_email_send_rate_limit'
        ? 'Too many emails were requested. Try again in an hour — or use Google sign-in.'
        : error.code === 'otp_expired'
          ? 'That code is wrong or has expired. Ask for a new email.'
          : error.code === 'invalid_credentials'
            ? 'Incorrect email or password. New here? Create an account below — or, if you previously signed in with an email link, use the email-code option.'
            : error.code === 'user_already_exists' || error.code === 'email_exists'
              ? 'An account with this email already exists. Switch to Sign in above.'
              : error.code === 'weak_password'
                ? 'That password is too weak. Use at least 8 characters.'
                : error.code === 'provider_not_enabled' || /provider.*not enabled|unsupported provider/i.test(error.message)
                  ? 'Google sign-in isn’t enabled on this site yet. Use email and password below.'
                  : error.code === 'email_provider_disabled'
                    ? 'Email accounts are disabled on this site right now. Try Google sign-in.'
                    : error.message,
  );

/**
 * Where sign-in/sign-up returns the browser: right back to the page the person
 * is standing on, never a forced detour to Settings. (The project's redirect
 * allowlist must include these paths — see the README.)
 */
const accountRedirect = () =>
  new URL(`${window.location.pathname}${window.location.hash}`, window.location.origin).href;

/** Password recovery is the exception: it lands on Settings, where the new password is set. */
const recoveryRedirect = () => new URL(`${import.meta.env.BASE_URL}settings#sync`, window.location.origin).href;

/** Records (in account metadata, so it holds on every device) that onboarding is done. */
export async function markOnboarded(): Promise<void> {
  if (!syncConfig) return;
  const { supabase } = await load();
  const { error } = await supabase().auth.updateUser({ data: { onboarded_at: nowIso() } });
  if (error) throw error;
}

/** Records (in account metadata, so it holds on every device) that the one-time review prompt was shown. */
export async function markReviewPrompted(): Promise<void> {
  if (!syncConfig) return;
  const { supabase } = await load();
  const { error } = await supabase().auth.updateUser({ data: { review_prompted_at: nowIso() } });
  if (error) throw error;
}

export async function signInWithPassword(email: string, password: string) {
  const { supabase } = await load();
  const { error } = await supabase().auth.signInWithPassword({ email, password });
  if (error) throw friendly(error);
}

/** Resolves to 'session' when signed in straight away, or 'confirm' when the project asks the user to confirm their email first. */
export async function signUpWithPassword(email: string, password: string): Promise<'session' | 'confirm'> {
  const { supabase } = await load();
  const { data, error } = await supabase().auth.signUp({ email, password, options: { emailRedirectTo: accountRedirect() } });
  if (error) throw friendly(error);
  return data.session ? 'session' : 'confirm';
}

const GOOGLE_NOT_ENABLED = 'Google sign-in isn’t enabled on this site yet. Use email and password below.';

/**
 * Hands the browser over to Google; the session arrives back through onAuthStateChange.
 * signInWithOAuth navigates away immediately, so when the provider is switched off in
 * Supabase the user would land on a raw JSON error page — ask first, and fail politely
 * inside the popup instead. An inconclusive check (offline, odd response) falls through
 * to the redirect, which is the pre-existing behaviour.
 */
export async function signInWithGoogle() {
  if (syncConfig) {
    try {
      const settings = await fetch(`${syncConfig.url}/auth/v1/settings`, { headers: { apikey: syncConfig.key } });
      if (settings.ok) {
        const body = (await settings.json()) as { external?: Record<string, unknown> };
        if (body.external && body.external.google !== true) throw new Error(GOOGLE_NOT_ENABLED);
      }
    } catch (error) {
      if (error instanceof Error && error.message === GOOGLE_NOT_ENABLED) throw error;
    }
  }
  const { supabase } = await load();
  const { error } = await supabase().auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: accountRedirect(), queryParams: { access_type: 'offline', prompt: 'consent' } },
  });
  if (error) throw friendly(error);
}

/**
 * Exchanges a Google Identity Services ID token for a Supabase session, in-page.
 * The account picker ran on this site's domain (branded with the consent screen), so the
 * visitor never sees the Supabase project domain. `nonce` is the raw value whose SHA-256
 * was handed to Google; omit it when WebCrypto was unavailable at sign-in time.
 */
export async function signInWithGoogleToken(credential: string, nonce?: string) {
  const { supabase } = await load();
  const { error } = await supabase().auth.signInWithIdToken({
    provider: 'google',
    token: credential,
    ...(nonce ? { nonce } : {}),
  });
  if (error) throw friendly(error);
}

export async function sendPasswordReset(email: string) {
  const { supabase } = await load();
  const { error } = await supabase().auth.resetPasswordForEmail(email, { redirectTo: recoveryRedirect() });
  if (error) throw friendly(error);
}

export async function sendSignInEmail(email: string) {
  const { supabase } = await load();
  const { error } = await supabase().auth.signInWithOtp({ email, options: { emailRedirectTo: accountRedirect() } });
  if (error) throw friendly(error);
}

export async function verifySignInCode(email: string, token: string) {
  const { supabase } = await load();
  const { error } = await supabase().auth.verifyOtp({ email, token, type: 'email' });
  if (error) throw friendly(error);
}

export async function signOut() {
  schedule.cancel();
  const { supabase } = await load();
  // "local" signs out this browser only, not the user's other devices. The session
  // is removed here first, so a failed request (e.g. offline) needs no action.
  const { error } = await supabase().auth.signOut({ scope: 'local' });
  if (error) console.warn(error.message);
}

export async function deleteCloudCopy() {
  const id = userId;
  if (!id) return;
  userId = null; // stop this tab syncing while the copy is removed
  schedule.cancel();
  const erase = async () => {
    const { supabase } = await load();
    const { error } = await supabase().from('documents').delete().eq('user_id', id);
    if (error) throw friendly(error);
    await saveSyncMemory({ userId: id, lastSyncedAt: '', base: {} });
    set({ lastSyncedAt: '' });
    await signOut();
  };
  try {
    await running;
    // The same lock as syncing, so another tab cannot upload in between.
    await (navigator.locks ? navigator.locks.request('smartresume:sync', erase) : erase());
  } catch (error) {
    userId = id;
    throw error;
  }
}
