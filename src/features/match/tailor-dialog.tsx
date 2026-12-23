import { FileEdit, RefreshCw, Wand2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Callout, Spinner } from '@/components/ui/card';
import { Dialog } from '@/components/ui/overlay';
import type { ActiveProvider } from '@/lib/ai/settings';
import type { ReviewedWording } from '@/lib/ats/tailor';
import type { JobPosting, Resume } from '@/lib/model/schema';
import { errorMessage } from '@/lib/utils';
import type { WritingRequest } from '../ai/assistant-dialog';
import { buildProposal, type Proposal } from '../ai/proposals';
import { acceptedBullets, BulletReview, draftBullets, draftSummary, SummaryReview, type BulletDraft, type SummaryDraft } from '../ai/review';

export interface TailorPlan {
  /** the tailored copy, not saved yet */
  copy: Resume;
  /** the suggestions to ask for */
  summary: WritingRequest | null;
  bullets: WritingRequest | null;
  /** the job whose bullets are reworded */
  latestJob: string;
}

export function planTailoring(copy: Resume, want: { summary: boolean; bullets: boolean }): TailorPlan {
  const section = copy.sections.find((s) => s.type === 'experience' && s.items.length > 0);
  const item = section?.type === 'experience' ? section.items[0] : undefined;
  return {
    copy,
    summary: want.summary ? { kind: 'summary', sectionId: copy.sections.find((s) => s.type === 'summary')?.id ?? '' } : null,
    bullets: want.bullets && section && item?.bullets.some((b) => b.text.trim()) ? { kind: 'bullets', sectionId: section.id, itemId: item.id } : null,
    latestJob: item ? [item.title, item.organization].filter(Boolean).join(' at ') : '',
  };
}

/** One set of suggestions, with its own errors, so that one failing doesn't cost the other. */
function useProposal(request: WritingRequest | null, copy: Resume, job: JobPosting, active: ActiveProvider | null) {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<{ proposal?: Proposal; error?: string; attempt: number }>({ attempt: -1 });
  const [useRules, setUseRules] = useState(!active);

  useEffect(() => {
    if (!request) return;
    const controller = new AbortController();
    buildProposal(copy, request, useRules ? null : active, job, controller.signal).then(
      (proposal) => !controller.signal.aborted && setState({ proposal, attempt }),
      (error: unknown) => !controller.signal.aborted && setState({ error: errorMessage(error), attempt }),
    );
    return () => controller.abort();
  }, [request, copy, job, active, useRules, attempt]);

  const loading = request !== null && state.attempt !== attempt;
  return {
    loading,
    proposal: loading ? undefined : state.proposal,
    error: loading ? undefined : state.error,
    useRules,
    retry: (rules = useRules) => {
      setUseRules(rules);
      setAttempt((a) => a + 1);
    },
  };
}

/** Shows the suggested wording for a tailored copy. Nothing is saved until the user creates it. */
export function TailorDialog({
  plan,
  job: currentJob,
  active: currentProvider,
  onClose,
  onCreate,
}: {
  plan: TailorPlan;
  job: JobPosting;
  active: ActiveProvider | null;
  onClose: () => void;
  onCreate: (wording: ReviewedWording) => Promise<void>;
}) {
  const { copy } = plan;
  // As they were when opened: a background sync must not ask the AI again.
  const [job] = useState(currentJob);
  const [active] = useState(currentProvider);
  const summary = useProposal(plan.summary, copy, job, active);
  const bullets = useProposal(plan.bullets, copy, job, active);
  const summaryOptions = summary.proposal?.kind === 'summary' ? summary.proposal : null;
  const bulletRows = bullets.proposal?.kind === 'bullets' ? bullets.proposal : null;

  // The user's edits, kept with the proposal they belong to.
  const [summaryEdit, setSummaryEdit] = useState<{ of: Proposal; value: SummaryDraft } | null>(null);
  const [bulletEdit, setBulletEdit] = useState<{ of: Proposal; rows: BulletDraft[] } | null>(null);
  const draft = useMemo(
    () => (summaryOptions ? (summaryEdit?.of === summaryOptions ? summaryEdit.value : draftSummary(summaryOptions.options, true)) : null),
    [summaryOptions, summaryEdit],
  );
  const rows = useMemo(() => (bulletRows ? (bulletEdit?.of === bulletRows ? bulletEdit.rows : draftBullets(bulletRows.rows)) : null), [bulletRows, bulletEdit]);

  const [busy, setBusy] = useState(false);
  const create = async () => {
    setBusy(true);
    try {
      await onCreate({
        summary: draft && draft.choice !== null ? draft.drafts[draft.choice] : undefined,
        bullets: rows ? acceptedBullets(rows) : undefined,
      });
    } catch (error) {
      toast.error(errorMessage(error));
      setBusy(false);
    }
  };

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && !busy && onClose()}
      title="Review your tailored copy"
      description="Keep only what is true. Nothing is saved until you create the copy, and your original stays as it is."
      className="max-w-2xl"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button variant="primary" loading={busy} disabled={summary.loading || bullets.loading} onClick={() => void create()}>
            <FileEdit /> Create tailored copy
          </Button>
        </>
      }
    >
      <div className="space-y-6">
        {plan.summary && (
          <section className="space-y-3">
            <h3 className="text-sm font-semibold text-slate-900">Professional summary</h3>
            {summary.loading && <Spinner label={summary.useRules ? 'Preparing suggestions…' : 'Asking the AI…'} className="py-4" />}
            {summary.error && (
              <Failure error={summary.error} kept="Your current summary will be kept." onRetry={summary.useRules ? undefined : () => summary.retry()} onRules={summary.useRules ? undefined : () => summary.retry(true)} />
            )}
            {summaryOptions && draft && (
              <SummaryReview
                optional
                current={summaryOptions.current}
                options={summaryOptions.options}
                value={draft}
                onChange={(value) => setSummaryEdit({ of: summaryOptions, value })}
              />
            )}
          </section>
        )}
        {plan.bullets && (
          <section className="space-y-3">
            <h3 className="text-sm font-semibold text-slate-900">Bullets for {plan.latestJob || 'your latest job'}</h3>
            {bullets.loading && <Spinner label="Asking the AI…" className="py-4" />}
            {bullets.error && <Failure error={bullets.error} kept="Your bullets will be kept as they are." onRetry={() => bullets.retry()} />}
            {bulletRows && rows && <BulletReview rows={rows} onChange={(next) => setBulletEdit({ of: bulletRows, rows: next })} />}
          </section>
        )}
      </div>
    </Dialog>
  );
}

function Failure({ error, kept, onRetry, onRules }: { error: string; kept: string; onRetry?: () => void; onRules?: () => void }) {
  return (
    <Callout
      tone="error"
      action={
        <span className="flex flex-wrap gap-2">
          {onRetry && (
            <Button size="sm" onClick={onRetry}>
              <RefreshCw /> Try again
            </Button>
          )}
          {onRules && (
            <Button size="sm" onClick={onRules}>
              <Wand2 /> Suggest without AI
            </Button>
          )}
        </span>
      }
    >
      {error} {kept}
    </Callout>
  );
}
