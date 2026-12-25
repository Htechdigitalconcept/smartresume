import { Cloud, LogOut, Mail, RefreshCw, Trash2 } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Callout, Card, CardBody, CardHeader, Spinner } from '@/components/ui/card';
import { useConfirm } from '@/components/ui/confirm';
import { TextField } from '@/components/ui/form';
import { useSync } from '@/hooks/use-sync';
import { deleteCloudCopy, sendSignInEmail, signOut, syncNow, verifySignInCode } from '@/lib/sync/controller';
import { errorMessage, plural, timeAgo } from '@/lib/utils';

export function SyncCard() {
  const sync = useSync();
  if (!sync.enabled) return null;
  return (
    <Card>
      <CardHeader
        icon={Cloud}
        title="Cloud backup and sync"
        description="Free sign-in (email link, no password): back up your resumes, cover letters and saved jobs, and reach them on every device."
      />
      <CardBody className="space-y-4">
        {!sync.ready ? <Spinner /> : sync.email ? <SignedIn /> : <SignIn />}
        <p className="text-xs text-slate-500">
          Only your account can read your documents, but whoever runs this site can access its database. API keys, version history and settings
          stay on this device.
        </p>
      </CardBody>
    </Card>
  );
}

function useAction() {
  const [busy, setBusy] = useState(false);
  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await action();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };
  return [busy, run] as const;
}

function SignIn() {
  const sync = useSync();
  const [email, setEmail] = useState('');
  const [sentTo, setSentTo] = useState('');
  const [code, setCode] = useState('');
  const [busy, run] = useAction();

  const send = (event: FormEvent) => {
    event.preventDefault();
    void run(async () => {
      await sendSignInEmail(email.trim());
      setSentTo(email.trim());
    });
  };
  const verify = (event: FormEvent) => {
    event.preventDefault();
    void run(() => verifySignInCode(sentTo, code.trim()));
  };

  return (
    <div className="space-y-3">
      {sync.status === 'error' && <Callout tone="warning">{sync.message}</Callout>}
      <form onSubmit={send} className="flex flex-wrap items-end gap-2">
        <TextField
          label="Email"
          type="email"
          autoComplete="email"
          required
          value={email}
          onValue={setEmail}
          className="min-w-56 flex-1"
        />
        <Button type="submit" variant="primary" loading={busy && !sentTo} disabled={!email.trim()}>
          <Mail /> {sentTo ? 'Send again' : 'Email me a sign-in link'}
        </Button>
      </form>
      {sentTo && (
        <>
          <Callout>
            We sent an email to {sentTo}. Open its link in this browser, or type the code here if the email contains one.
          </Callout>
          <form onSubmit={verify} className="flex flex-wrap items-end gap-2">
            <TextField label="Code from the email" inputMode="numeric" autoComplete="one-time-code" value={code} onValue={setCode} className="w-48" />
            <Button type="submit" loading={busy} disabled={code.trim().length < 6}>
              Sign in
            </Button>
          </form>
        </>
      )}
    </div>
  );
}

function SignedIn() {
  const sync = useSync();
  const confirm = useConfirm();
  const [busy, run] = useAction();
  const [counts, setCounts] = useState<Record<string, number> | null>(null);
  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const [{ supabase }, { SYNC_KINDS }] = await Promise.all([import('@/lib/sync/supabase'), import('@/lib/sync/engine')]);
        const db = supabase();
        const uid = (await db.auth.getUser()).data.user?.id;
        if (!uid || !alive) return;
        const entries = await Promise.all(
          SYNC_KINDS.map(async (kind) => {
            const { count } = await db.from('documents').select('kind', { count: 'exact', head: true }).eq('user_id', uid).eq('kind', kind);
            return [kind, count ?? 0] as const;
          }),
        );
        if (alive) setCounts(Object.fromEntries(entries));
      } catch {
        // Counts are a nicety; the sync status below still tells the story.
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const remove = async () => {
    const ok = await confirm({
      title: 'Delete your cloud copy?',
      description: 'Your documents stay on this device. Sign out on your other devices first, or they will upload their copies again.',
      confirmLabel: 'Delete cloud copy',
      danger: true,
    });
    if (ok)
      await run(async () => {
        await deleteCloudCopy();
        toast.success('Cloud copy deleted');
      });
  };

  return (
    <div className="space-y-3">
      <p className="text-sm text-slate-700">
        Signed in as <span className="font-medium">{sync.email}</span>
      </p>
      {counts && (
        <p className="text-sm text-slate-600">
          In your account: {plural(counts.resume ?? 0, 'resume')}, {plural(counts.job ?? 0, 'job')} and {plural(counts.letter ?? 0, 'letter')} —
          safe on every device you sign in on.
        </p>
      )}
      {sync.status === 'other-account' ? (
        <Callout tone="warning" title="These documents were synced with another account">
          <p>Add them to this account only if they are yours. On a shared computer, sign out and use “Delete all data” instead.</p>
          <Button size="sm" className="mt-2" onClick={() => void syncNow({ adopt: true })}>
            Add them to this account
          </Button>
        </Callout>
      ) : sync.status === 'error' ? (
        <Callout tone="error">{sync.message}</Callout>
      ) : (
        <p className="text-xs text-slate-500" role="status">
          {sync.status === 'syncing'
            ? 'Syncing…'
            : sync.lastSyncedAt
              ? `Last synced ${timeAgo(sync.lastSyncedAt)}${sync.message ? ` · ${sync.message}` : ''}`
              : 'Not synced yet'}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button variant="primary" loading={sync.status === 'syncing'} disabled={sync.status === 'other-account'} onClick={() => void syncNow()}>
          <RefreshCw /> Sync now
        </Button>
        <Button loading={busy} onClick={() => void run(signOut)}>
          <LogOut /> Sign out
        </Button>
        <Button variant="ghost" className="text-rose-600 hover:bg-rose-50 hover:text-rose-700" onClick={() => void remove()}>
          <Trash2 /> Delete cloud copy
        </Button>
      </div>
    </div>
  );
}
