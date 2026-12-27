import { Cloud, LogIn, LogOut, RefreshCw, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Callout, Card, CardBody, CardHeader, Spinner } from '@/components/ui/card';
import { useConfirm } from '@/components/ui/confirm';
import { useAuthDialog } from '@/features/auth/auth-dialog';
import { useSync } from '@/hooks/use-sync';
import { deleteCloudCopy, signOut, syncNow } from '@/lib/sync/controller';
import { errorMessage, plural, timeAgo } from '@/lib/utils';

export function SyncCard() {
  const sync = useSync();
  if (!sync.enabled) return null;
  return (
    <Card>
      <CardHeader
        icon={Cloud}
        title="Cloud backup and sync"
        description="Create a free account (email & password or Google): back up your resumes, cover letters and saved jobs, and reach them on every device."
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
  const auth = useAuthDialog();
  const navigate = useNavigate();
  return (
    <div className="space-y-3">
      {sync.status === 'error' && <Callout tone="warning">{sync.message}</Callout>}
      <p className="text-sm text-slate-600">
        Sign in with Google, or create a free account with email and password. Premium templates, Word downloads, hosted AI help and Test Sprint papers unlock as soon as you do.
      </p>
      <Button variant="primary" onClick={() => (auth ? auth.openAuth('signin') : navigate('/settings#sync'))}>
        <LogIn /> Sign in or create account
      </Button>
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
