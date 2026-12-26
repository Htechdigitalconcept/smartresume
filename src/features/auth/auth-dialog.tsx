import { Cloud, Eye, EyeOff, Lock, Sparkles } from 'lucide-react';
import { createContext, useContext, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Callout } from '@/components/ui/card';
import { Field, Input, TextField } from '@/components/ui/form';
import { Dialog, Tabs } from '@/components/ui/overlay';
import { useSync } from '@/hooks/use-sync';
import { GoogleButton } from '@/features/auth/google-button';
import { googleClientId } from '@/lib/sync/config';
import {
  sendPasswordReset,
  sendSignInEmail,
  signInWithGoogle,
  signInWithPassword,
  signUpWithPassword,
  verifySignInCode,
} from '@/lib/sync/controller';
import { errorMessage } from '@/lib/utils';

export type AuthMode = 'signin' | 'signup';

const AuthContext = createContext<{ openAuth: (mode?: AuthMode) => void } | null>(null);

/** Opens the branded account popup from anywhere inside the app shell; null outside it. */
export const useAuthDialog = () => useContext(AuthContext);

export function AuthDialogProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<AuthMode>('signin');
  const openAuth = (next: AuthMode = 'signin') => {
    setMode(next);
    setOpen(true);
  };
  return (
    <AuthContext.Provider value={{ openAuth }}>
      {children}
      {/* Remounted on every open so the form always starts clean in the requested mode. */}
      <AuthDialog key={open ? `open-${mode}` : 'closed'} open={open} onOpenChange={setOpen} initialMode={mode} />
    </AuthContext.Provider>
  );
}

const BENEFITS = [
  { icon: Cloud, label: 'Syncs across devices' },
  { icon: Lock, label: 'Private to your account' },
  { icon: Sparkles, label: 'Premium templates & Test Sprint free' },
];

const GoogleMark = () => (
  <svg viewBox="0 0 24 24" className="size-4.5" aria-hidden>
    <path
      fill="#4285F4"
      d="M23.5 12.3c0-.9-.1-1.5-.3-2.2H12v4.3h6.5c-.1 1.1-.8 2.7-2.4 3.8l3.7 2.9c2.3-2.1 3.7-5.1 3.7-8.8z"
    />
    <path
      fill="#34A853"
      d="M12 24c3.2 0 5.9-1.1 7.9-2.9l-3.7-2.9c-1 .7-2.4 1.2-4.2 1.2-3.2 0-5.9-2.2-6.9-5.1L1.3 17.2C3.3 21.2 7.3 24 12 24z"
    />
    <path
      fill="#FBBC05"
      d="M5.1 14.3c-.24-.7-.38-1.5-.38-2.3s.14-1.6.38-2.3L1.3 6.8C.47 8.4 0 10.1 0 12s.47 3.6 1.3 5.2l3.8-2.9z"
    />
    <path
      fill="#EA4335"
      d="M12 4.7c1.8 0 3 .8 3.7 1.4l3.3-3.2C17.9 1.1 15.2 0 12 0 7.3 0 3.3 2.8 1.3 6.8l3.8 2.9C6.1 6.9 8.8 4.7 12 4.7z"
    />
  </svg>
);

export function AuthDialog({
  open,
  onOpenChange,
  initialMode = 'signin',
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialMode?: AuthMode;
}) {
  const sync = useSync();
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState<'password' | 'google' | 'code' | 'reset' | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [showCode, setShowCode] = useState(false);
  const [sentTo, setSentTo] = useState('');
  const [code, setCode] = useState('');
  const [gisUnavailable, setGisUnavailable] = useState(false);

  // A completed sign-in (password or Google return) closes the popup.
  useEffect(() => {
    if (open && sync.email) onOpenChange(false);
  }, [open, sync.email, onOpenChange]);

  const fail = (caught: unknown) => setError(errorMessage(caught));

  const submitPassword = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setNotice(null);
    setBusy('password');
    try {
      if (mode === 'signin') {
        await signInWithPassword(email.trim(), password);
      } else {
        const result = await signUpWithPassword(email.trim(), password);
        if (result === 'confirm') {
          setNotice(`Account created for ${email.trim()}. Check your email to confirm it, then sign in with your password.`);
          setMode('signin');
          setPassword('');
          return;
        }
      }
      onOpenChange(false);
    } catch (caught) {
      fail(caught);
    } finally {
      setBusy(null);
    }
  };

  const google = async () => {
    setError('');
    setBusy('google');
    try {
      await signInWithGoogle(); // the browser leaves for Google and comes back signed in
    } catch (caught) {
      fail(caught);
      setBusy(null);
    }
  };

  const reset = async () => {
    setError('');
    setNotice(null);
    if (!email.trim()) {
      setError('Enter your email above first, then choose “Forgot password”.');
      return;
    }
    setBusy('reset');
    try {
      await sendPasswordReset(email.trim());
      setNotice(`We emailed ${email.trim()} a link to choose a new password.`);
    } catch (caught) {
      fail(caught);
    } finally {
      setBusy(null);
    }
  };

  const sendCode = async () => {
    setError('');
    setBusy('code');
    try {
      await sendSignInEmail(email.trim());
      setSentTo(email.trim());
    } catch (caught) {
      fail(caught);
    } finally {
      setBusy(null);
    }
  };

  const verifyCode = async () => {
    setError('');
    setBusy('code');
    try {
      await verifySignInCode(sentTo, code.trim());
      onOpenChange(false);
    } catch (caught) {
      fail(caught);
    } finally {
      setBusy(null);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      className="max-w-md"
      title={
        <span className="flex items-center gap-2">
          <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" width={24} height={24} />
          SmartResume
        </span>
      }
      description={
        mode === 'signup'
          ? 'Create your free account — backup, sync and Premium templates & Test Sprint papers are included.'
          : 'Welcome back. Sign in to back up your work and sync across devices.'
      }
    >
      <div className="space-y-5">
        <ul className="grid grid-cols-3 gap-2 text-center">
          {BENEFITS.map((benefit) => (
            <li key={benefit.label} className="rounded-xl bg-brand-50 px-2 py-2.5">
              <benefit.icon className="mx-auto size-4 text-brand-700" aria-hidden />
              <span className="mt-1 block text-[11px] leading-tight font-medium text-brand-800">{benefit.label}</span>
            </li>
          ))}
        </ul>

        {googleClientId && !gisUnavailable ? (
          <GoogleButton onUnavailable={() => setGisUnavailable(true)} onError={fail} onDone={() => onOpenChange(false)} />
        ) : (
          <Button variant="outline" size="lg" className="w-full" loading={busy === 'google'} onClick={() => void google()}>
            <GoogleMark /> Continue with Google
          </Button>
        )}

        <div className="flex items-center gap-3 text-xs text-slate-400" aria-hidden>
          <span className="h-px flex-1 bg-slate-200" />
          or with email
          <span className="h-px flex-1 bg-slate-200" />
        </div>

        <Tabs
          value={mode}
          onValueChange={(next: AuthMode) => {
            setMode(next);
            setError('');
            setNotice(null);
          }}
          tabs={[
            { value: 'signin', label: 'Sign in' },
            { value: 'signup', label: 'Create account' },
          ]}
        >
          <form onSubmit={(e) => void submitPassword(e)} className="space-y-4">
            <TextField
              label="Email"
              type="email"
              autoComplete="email"
              required
              placeholder="you@example.com"
              value={email}
              onValue={setEmail}
            />
            <Field
              label="Password"
              hint={mode === 'signup' ? 'At least 8 characters.' : undefined}
              action={
                mode === 'signin' ? (
                  <button
                    type="button"
                    className="text-[13px] font-medium text-brand-700 hover:underline"
                    onClick={() => void reset()}
                    disabled={busy === 'reset'}
                  >
                    Forgot password?
                  </button>
                ) : undefined
              }
            >
              {(a11y) => (
                <div className="relative">
                  <Input
                    {...a11y}
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                    required
                    minLength={mode === 'signup' ? 8 : undefined}
                    placeholder="••••••••"
                    className="pr-10"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute top-1/2 right-1 -translate-y-1/2 rounded-md p-1.5 text-slate-400 hover:text-slate-700"
                    onClick={() => setShowPassword((v) => !v)}
                  >
                    {showPassword ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
                  </button>
                </div>
              )}
            </Field>

            {error && <Callout tone="error">{error}</Callout>}
            {notice && <Callout>{notice}</Callout>}

            <Button type="submit" variant="primary" size="lg" className="w-full" loading={busy === 'password'}>
              {mode === 'signup' ? 'Create free account' : 'Sign in'}
            </Button>
          </form>
        </Tabs>

        <div className="border-t border-slate-100 pt-3">
          {!showCode ? (
            <button type="button" className="text-[13px] font-medium text-brand-700 hover:underline" onClick={() => setShowCode(true)}>
              Sign in with an email code instead
            </button>
          ) : (
            <div className="space-y-3">
              <p className="text-[13px] text-slate-500">
                Already have an account from the old email-link sign-in? Enter your email above, then get a one-time code here — no password
                needed.
              </p>
              {!sentTo ? (
                <Button variant="secondary" loading={busy === 'code'} disabled={!email.trim()} onClick={() => void sendCode()}>
                  Email me a sign-in code
                </Button>
              ) : (
                <div className="flex flex-wrap items-end gap-2">
                  <TextField
                    label={`Code sent to ${sentTo}`}
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    value={code}
                    onValue={setCode}
                    className="w-44"
                  />
                  <Button loading={busy === 'code'} disabled={code.trim().length < 6} onClick={() => void verifyCode()}>
                    Verify and sign in
                  </Button>
                </div>
              )}
            </div>
          )}
          <p className="mt-3 text-xs text-slate-400">
            Free for the core tools, always. Your CVs stay on your device locally; signing in adds a private synced copy only your account can
            read.
          </p>
        </div>
      </div>
    </Dialog>
  );
}
