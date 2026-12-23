import { Eye, GitCompareArrows, History, RotateCcw, Save, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { ResumeThumbnail } from '@/components/resume/preview';
import { Button } from '@/components/ui/button';
import { Badge, EmptyState, Spinner } from '@/components/ui/card';
import { useConfirm, usePrompt } from '@/components/ui/confirm';
import { Dialog } from '@/components/ui/overlay';
import { useStored } from '@/hooks/use-stored';
import { diffResumeVersions, hasDiffChanges } from '@/lib/model/version-diff';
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
  const [comparing, setComparing] = useState<string | null>(null);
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
                <Button size="sm" variant="ghost" aria-expanded={comparing === version.id} onClick={() => setComparing(comparing === version.id ? null : version.id)}>
                  <GitCompareArrows /> {comparing === version.id ? 'Hide changes' : 'Compare'}
                </Button>
                <Button size="sm" variant="ghost" onClick={() => void restore(version)}>
                  <RotateCcw /> Restore
                </Button>
                <Button size="sm" variant="ghost" aria-label={`Delete ${version.label}`} onClick={() => void remove(version)}>
                  <Trash2 />
                </Button>
              </div>
              {comparing === version.id && <VersionDiffView before={version.data} after={resume} />}
              {previewing === version.id && <ResumeThumbnail resume={version.data} className="mt-2 rounded border border-slate-200" />}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function VersionDiffView({ before, after }: { before: Resume; after: Resume }) {
  const diff = diffResumeVersions(before, after);
  if (!hasDiffChanges(diff)) {
    return <p className="mt-2 rounded bg-slate-50 px-3 py-2 text-xs text-slate-600">No changes in headline, summary, skills, or bullets compared to current version.</p>;
  }
  return (
    <div className="mt-2 space-y-2.5 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
      {diff.headlineChanged && (
        <div>
          <p className="font-semibold text-slate-700">Headline</p>
          <p className="text-rose-700 line-through">{diff.beforeHeadline || '(empty)'}</p>
          <p className="text-emerald-800">{diff.afterHeadline || '(empty)'}</p>
        </div>
      )}
      {diff.summaryChanged && (
        <div>
          <p className="font-semibold text-slate-700">Summary</p>
          <p className="text-rose-700 line-through">{diff.beforeSummary || '(empty)'}</p>
          <p className="mt-1 text-emerald-800">{diff.afterSummary || '(empty)'}</p>
        </div>
      )}
      {(diff.skillsAdded.length > 0 || diff.skillsRemoved.length > 0) && (
        <div>
          <p className="font-semibold text-slate-700">Skills</p>
          <div className="mt-1 flex flex-wrap gap-1">
            {diff.skillsAdded.map((s) => (
              <span key={`add-${s}`} className="rounded bg-emerald-100 px-1.5 py-0.5 text-emerald-900">
                + {s}
              </span>
            ))}
            {diff.skillsRemoved.map((s) => (
              <span key={`rem-${s}`} className="rounded bg-rose-100 px-1.5 py-0.5 text-rose-900 line-through">
                {s}
              </span>
            ))}
          </div>
        </div>
      )}
      {(diff.bulletsAdded.length > 0 || diff.bulletsRemoved.length > 0) && (
        <div>
          <p className="font-semibold text-slate-700">Experience bullets</p>
          <ul className="mt-1 space-y-1">
            {diff.bulletsAdded.map((b, i) => (
              <li key={`ba-${i}`} className="text-emerald-800">
                + {b}
              </li>
            ))}
            {diff.bulletsRemoved.map((b, i) => (
              <li key={`br-${i}`} className="text-rose-700 line-through">
                {b}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
