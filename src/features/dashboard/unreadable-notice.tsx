import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Callout } from '@/components/ui/card';
import { useConfirm } from '@/components/ui/confirm';
import { useStored } from '@/hooks/use-stored';
import { deleteUnreadable, listUnreadable, type DocumentStore } from '@/lib/storage/repo';
import { errorMessage, plural } from '@/lib/utils';

const NAMES: Record<DocumentStore, string> = { resumes: 'resume', versions: 'saved version', jobs: 'job', letters: 'cover letter' };

/** Says when saved documents can't be opened, instead of letting them silently disappear. */
export function UnreadableNotice() {
  const { data } = useStored(['resumes', 'versions', 'jobs', 'letters'], listUnreadable);
  const confirm = useConfirm();
  if (!data?.length) return null;

  const counts = (Object.keys(NAMES) as DocumentStore[])
    .map((store) => [data.filter((u) => u.store === store).length, NAMES[store]] as const)
    .filter(([count]) => count > 0)
    .map(([count, name]) => plural(count, name));

  const attempt = (action: () => Promise<unknown>) => action().catch((error: unknown) => toast.error(errorMessage(error)));
  const backup = async () => {
    // On demand, so the backup code does not ship with the dashboard.
    const { downloadBackup } = await import('../settings/download-backup');
    await downloadBackup();
    toast.success('Backup downloaded, including what could not be opened.');
  };
  const remove = async () => {
    const description = 'They cannot be recovered afterwards unless you have a backup file or a copy in your account.';
    if (await confirm({ title: 'Remove what can’t be opened?', description, confirmLabel: 'Remove', danger: true })) await deleteUnreadable();
  };

  return (
    <Callout
      tone="warning"
      className="mb-4"
      title="Some saved documents can’t be opened"
      action={
        <span className="flex flex-wrap gap-2">
          <Button size="sm" onClick={() => void attempt(backup)}>
            Download a backup
          </Button>
          <Button size="sm" variant="ghost" onClick={() => void attempt(remove)}>
            Remove them
          </Button>
        </span>
      }
    >
      {counts.join(', ')}: damaged, or saved by a newer version of SmartResume. Nothing has been deleted. Reload the page to get the latest version, and
      keep a backup file, which includes them.
    </Callout>
  );
}
