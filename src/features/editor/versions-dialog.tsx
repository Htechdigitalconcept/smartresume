import { Eye, History, RotateCcw, Save, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { ResumeThumbnail } from '@/components/resume/preview';
import { Button } from '@/components/ui/button';
import { Badge, EmptyState, Spinner } from '@/components/ui/card';
import { useConfirm, usePrompt } from '@/components/ui/confirm';
import { Dialog } from '@/components/ui/overlay';
import { useStored } from '@/hooks/use-stored';
import type { Resume, ResumeVersion } from '@/lib/model/schema';
import { deleteVersion, listVersions, restoreVersion, saveVersion } from '@/lib/storage/repo';
import { errorMessage, timeAgo } from '@/lib/utils';

export function VersionsDialog({
  open,
  onOpenChange,
  resume,
  flush,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  resume: Resume;
  flush: () => Promise<void>;
}) {
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      variant="sheet"
      title="Version history"
      description="Versions are saved on this device before AI changes, tailoring and restores."
    >
      <VersionList resume={resume} flush={flush} close={() => onOpenChange(false)} />
    </Dialog>
  );
}

function VersionList({ resume, flush, close }: { resume: Resume; flush: () => Promise<void>; close: () => void }) {
  const versions = useStored(['versions'], () => listVersions(resume.id), [resume.id]);
  const [previewing, setPreviewing] = useState<string | null>(null);
  const confirm = useConfirm();
  const prompt = usePrompt();

  const saveNow = async () => {
    const label = await prompt({ title: 'Save a version', label: 'Name', initial: `Version ${new Date().toLocaleDateString()}` });
    if (!label) return;
    await saveVersion(resume, 'manual', label);
    toast.success('Version saved');
  };

  const restore = async (version: ResumeVersion) => {
    if (!(await confirm({ title: `Restore “${version.label}”?`, description: 'Your current resume is saved as a version first, so nothing is lost.', confirmLabel: 'Restore' })))
      return;
    try {
      await flush();
      await restoreVersion(version.id);
      toast.success('Version restored');
      close();
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  const remove = async (version: ResumeVersion) => {
    if (await confirm({ title: `Delete “${version.label}”?`, confirmLabel: 'Delete', danger: true })) await deleteVersion(version.id);
  };

  return (
    <div className="space-y-3">
      <Button variant="secondary" className="w-full" onClick={() => void saveNow()}>
        <Save /> Save current version
      </Button>
      {versions.loading ? (
        <Spinner />
      ) : !versions.data?.length ? (
        <EmptyState icon={History} title="No versions yet">
          Save one before making big changes.
        </EmptyState>
      ) : (
        <ul className="space-y-2">
          {versions.data.map((version) => (
            <li key={version.id} className="rounded-lg border border-slate-200 p-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-slate-800">{version.label}</p>
                  <p className="text-xs text-slate-500">
                    {new Date(version.createdAt).toLocaleString()} · {timeAgo(version.createdAt)}
                  </p>
                </div>
                {version.reason !== 'manual' && <Badge>Automatic</Badge>}
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                <Button size="sm" variant="ghost" aria-expanded={previewing === version.id} onClick={() => setPreviewing(previewing === version.id ? null : version.id)}>
                  <Eye /> {previewing === version.id ? 'Hide' : 'Preview'}
                </Button>
                <Button size="sm" variant="ghost" onClick={() => void restore(version)}>
                  <RotateCcw /> Restore
                </Button>
                <Button size="sm" variant="ghost" aria-label={`Delete ${version.label}`} onClick={() => void remove(version)}>
                  <Trash2 />
                </Button>
              </div>
              {previewing === version.id && <ResumeThumbnail resume={version.data} className="mt-2 rounded border border-slate-200" />}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
