import { ChevronDown, Download, FileText, FileType2, Printer } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button, type ButtonProps } from '@/components/ui/button';
import { PremiumBadge } from '@/components/ui/card';
import { usePremiumGate } from '@/hooks/use-premium-gate';
import { Dropdown, MenuItem, MenuLabel } from '@/components/ui/overlay';
import { dueForShareNudge, recordShareNudge, shareInvite } from '@/lib/analytics/install';
import { downloadBytes, exportDocument, exportFileName, MIME, type ExportFormat } from '@/lib/export';
import {
  OPEN_REVIEW_PROMPT_EVENT,
  fetchMyReview,
  rememberReviewPrompt,
  reviewPromptDue,
  reviewPromptSeenLocally,
} from '@/lib/reviews';
import { getSyncState, markReviewPrompted } from '@/lib/sync/controller';
import type { DesignSettings, Resume } from '@/lib/model/schema';
import { logActivity } from '@/lib/storage/repo';
import { buildDocument, type DocumentModel } from '@/lib/templates/document';
import { errorMessage } from '@/lib/utils';

export interface Exportable {
  model: () => DocumentModel;
  design: DesignSettings;
  fileName: (format: ExportFormat) => string;
  activity: string;
  resumeId?: string;
  /** problems worth mentioning, e.g. missing contact details */
  warnings?: string[];
}

export const resumeExport = (resume: Resume): Exportable => ({
  model: () => buildDocument(resume),
  design: resume.design,
  fileName: (format) => exportFileName(resume.profile.fullName || resume.name, 'Resume', format),
  activity: `Downloaded “${resume.name}”`,
  resumeId: resume.id,
  warnings: [
    !resume.profile.fullName.trim() && 'your name',
    !resume.profile.email.trim() && !resume.profile.phone.trim() && 'an email address or phone number',
  ].filter((w): w is string => Boolean(w)),
});

export async function download(source: Exportable, format: ExportFormat) {
  const bytes = await exportDocument(source.model(), source.design, format);
  downloadBytes(bytes, source.fileName(format), MIME[format]);
  await logActivity('export', `${source.activity} as ${format.toUpperCase()}`, source.resumeId);
  if (source.warnings?.length) toast.warning(`Downloaded, but it is missing ${source.warnings.join(' and ')}.`);
  else if (!(await reviewPromptAfterDownload(format))) void nudgeAfterDownload();
}

/**
 * The value moment: a signed-in user's first PDF/Word download. Asks once per
 * account (see `reviewPromptDue`) — and when it fires it takes the place of the
 * share nudge, so a download never stacks two asks. Never throws. Returns
 * whether the prompt was shown.
 */
async function reviewPromptAfterDownload(format: ExportFormat): Promise<boolean> {
  try {
    const sync = getSyncState();
    const base = {
      email: sync.email,
      enabled: sync.enabled,
      reviewPromptedAt: sync.reviewPromptedAt,
      promptedLocally: reviewPromptSeenLocally(sync.email),
      format,
    };
    if (!reviewPromptDue({ ...base, alreadyReviewed: false })) return false;
    const own = await fetchMyReview();
    if (own) {
      // Already reviewed (maybe on another device): suppress here too, quietly.
      rememberReviewPrompt(sync.email);
      return false;
    }
    rememberReviewPrompt(sync.email);
    void markReviewPrompted().catch(() => undefined);
    toast.success('Enjoying SmartResume?', {
      description: 'Your download is ready. A quick rating helps other job hunters find us.',
      duration: 10_000,
      action: {
        label: 'Rate it',
        onClick: () => {
          if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(OPEN_REVIEW_PROMPT_EVENT));
        },
      },
    });
    return true;
  } catch {
    return false;
  }
}

/** A gentle "tell a friend" after a download — welcome back at most weekly, never nagging. */
async function nudgeAfterDownload() {
  if (!(await dueForShareNudge())) return;
  await recordShareNudge();
  toast.success('Know someone job-hunting? Tell them about SmartResume — free and private.', {
    duration: 7000,
    action: {
      label: 'Share',
      onClick: () => void shareInvite().then((r) => r === 'copied' && toast.success('Share link copied — paste it anywhere.')),
    },
  });
}

/** Opens the PDF in a new tab so the browser's print dialog can be used. */
async function print(source: Exportable) {
  const tab = window.open('', '_blank');
  const bytes = await exportDocument(source.model(), source.design, 'pdf');
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: MIME.pdf }));
  if (tab) tab.location.href = url;
  else downloadBytes(bytes, source.fileName('pdf'), MIME.pdf);
  setTimeout(() => URL.revokeObjectURL(url), 5 * 60_000);
}

export function ExportMenu({ source, size = 'sm', variant = 'primary' }: { source: Exportable; size?: ButtonProps['size']; variant?: ButtonProps['variant'] }) {
  const [busy, setBusy] = useState(false);
  const premiumGate = usePremiumGate({ message: 'Word (.docx) downloads are Premium — free with a free sign-in while Premium launches. PDF downloads stay free.' });

  const run = async (task: () => Promise<void>) => {
    setBusy(true);
    try {
      await task();
    } catch (error) {
      toast.error(`Could not create the file. ${errorMessage(error)}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dropdown
      trigger={
        <Button variant={variant} size={size} loading={busy} aria-label="Download">
          {!busy && <Download />}
          <span className="hidden sm:inline">Download</span>
          <ChevronDown className="-mr-0.5 opacity-70" />
        </Button>
      }
    >
      <MenuLabel>Download as</MenuLabel>
      <MenuItem onSelect={() => void run(() => download(source, 'pdf'))}>
        <FileType2 /> PDF · structured data (best for applications)
      </MenuItem>
      <MenuItem
        onSelect={() => {
          if (!premiumGate(true)) void run(() => download(source, 'docx'));
        }}
      >
        <FileText /> Word (DOCX) <PremiumBadge />
      </MenuItem>
      <MenuItem onSelect={() => void run(() => download(source, 'txt'))}>
        <FileText /> Plain text
      </MenuItem>
      <MenuItem onSelect={() => void run(() => print(source))}>
        <Printer /> Print
      </MenuItem>
    </Dropdown>
  );
}
