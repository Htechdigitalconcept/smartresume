import { RefreshCw, Sparkles, Wand2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Badge, Callout, Spinner } from '@/components/ui/card';
import { Dialog } from '@/components/ui/overlay';
import { findSection, type AssistantRequest, type Update } from '@/features/editor/actions';
import type { ActiveProvider } from '@/lib/ai/settings';
import type { JobPosting, Resume, Section } from '@/lib/model/schema';
import { getJob, saveVersion } from '@/lib/storage/repo';
import { errorMessage, plural } from '@/lib/utils';
import { BuiltinOffer } from './builtin-offer';
import { buildProposal, type Proposal } from './proposals';
import { acceptedBullets, BulletReview, draftBullets, draftSummary, SummaryReview } from './review';
import { useAiProvider } from './use-ai';

const titles = { summary: 'Professional summary', bullets: 'Improve bullet points', skills: 'Organise skills' };

/** The coach has its own dialog. */
export type WritingRequest = Exclude<AssistantRequest, { kind: 'coach' }>;

export function AssistantDialog({
  request,
  resume,
  update,
  onClose,
}: {
  request: WritingRequest | null;
  resume: Resume;
  update: Update;
  onClose: () => void;
}) {
  const ai = useAiProvider();
  return (
    <Dialog
      open={request !== null}
      onOpenChange={(open) => !open && onClose()}
      title={request ? titles[request.kind] : ''}
      description="Review each suggestion. Nothing changes until you apply it."
      className="max-w-2xl"
    >
      {request && !ai.loading && (
        <AssistantBody key={JSON.stringify(request)} request={request} resume={resume} update={update} onClose={onClose} active={ai.active} label={ai.label} sentTo={ai.sentTo} />
      )}
    </Dialog>
  );
}

function AssistantBody({
  request,
  resume,
  update,
  onClose,
  active,
  label,
  sentTo,
}: {
  request: WritingRequest;
  resume: Resume;
  update: Update;
  onClose: () => void;
  active: ActiveProvider | null;
  label: string;
  sentTo: string;
}) {
  const [useRules, setUseRules] = useState(!active);
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<{ proposal?: Proposal; error?: string; key: string }>({ key: '' });
  // Includes the provider, so switching one on replaces the rule-based proposal.
  const key = `${useRules}:${attempt}:${active?.id ?? ''}`;
  // The dialog works on the resume as it was when opened.
  const snapshot = useRef(resume);

  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      try {
        const job: JobPosting | null = snapshot.current.target.jobId ? ((await getJob(snapshot.current.target.jobId)) ?? null) : null;
        const proposal = await buildProposal(snapshot.current, request, useRules ? null : active, job, controller.signal);
        if (!controller.signal.aborted) setState({ proposal, key });
      } catch (error) {
        if (!controller.signal.aborted) setState({ error: errorMessage(error), key });
      }
    })();
    return () => controller.abort();
  }, [key, request, useRules, active]);

  const loading = state.key !== key;

  const applied = async () => {
    await saveVersion(snapshot.current, 'before-ai', useRules ? 'Before writing suggestions' : 'Before AI changes');
    onClose();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Badge tone={useRules ? 'neutral' : 'brand'}>
          {useRules ? <Wand2 className="size-3" /> : <Sparkles className="size-3" />}
          {useRules ? 'Rule-based suggestions (no AI)' : label}
        </Badge>
        <span className="flex gap-2">
          {active && (
            <Button size="sm" variant="ghost" onClick={() => setUseRules(!useRules)}>
              {useRules ? 'Use AI' : 'Use rule-based'}
            </Button>
          )}
          {!useRules && (
            <Button size="sm" variant="ghost" onClick={() => setAttempt((a) => a + 1)} disabled={loading}>
              <RefreshCw /> Try again
            </Button>
          )}
        </span>
      </div>

      {!useRules && active && (
        <p className="text-xs text-slate-500">
          The text needed for this task is sent to {sentTo}. Your name and contact details are
          not included.
        </p>
      )}
      {!active && <BuiltinOffer onEnabled={() => setUseRules(false)} />}

      {loading ? (
        <Spinner label={useRules ? 'Preparing suggestions…' : 'Asking the AI…'} />
      ) : state.error ? (
        <Callout
          tone="error"
          action={
            !useRules && (
              <Button size="sm" onClick={() => setUseRules(true)}>
                Use the rule-based assistant instead
              </Button>
            )
          }
        >
          {state.error}
        </Callout>
      ) : state.proposal?.kind === 'summary' ? (
        <SummaryProposal key={key} proposal={state.proposal} update={update} sectionId={request.kind === 'summary' ? request.sectionId : ''} onApplied={applied} />
      ) : state.proposal?.kind === 'bullets' ? (
        <BulletProposal key={key} proposal={state.proposal} update={update} request={request} onApplied={applied} />
      ) : state.proposal?.kind === 'skills' ? (
        <SkillsProposal key={key} proposal={state.proposal} update={update} onApplied={applied} />
      ) : null}
    </div>
  );
}

function SummaryProposal({
  proposal,
  update,
  sectionId,
  onApplied,
}: {
  proposal: Extract<Proposal, { kind: 'summary' }>;
  update: Update;
  sectionId: string;
  onApplied: () => Promise<void>;
}) {
  const [value, setValue] = useState(() => draftSummary(proposal.options));
  const text = value.drafts[value.choice ?? 0]?.trim();

  const apply = async () => {
    await onApplied();
    update((d) => {
      const section = findSection(d, sectionId);
      if (section?.type === 'summary' && text) section.content = text;
    });
    toast.success('Summary updated');
  };

  return (
    <div className="space-y-3">
      <SummaryReview current={proposal.current} options={proposal.options} value={value} onChange={setValue} />
      <div className="flex justify-end">
        <Button variant="primary" onClick={() => void apply()} disabled={!text}>
          Use option {(value.choice ?? 0) + 1}
        </Button>
      </div>
    </div>
  );
}

function BulletProposal({
  proposal,
  update,
  request,
  onApplied,
}: {
  proposal: Extract<Proposal, { kind: 'bullets' }>;
  update: Update;
  request: AssistantRequest;
  onApplied: () => Promise<void>;
}) {
  const [rows, setRows] = useState(() => draftBullets(proposal.rows));
  const accepted = acceptedBullets(rows);

  const apply = async () => {
    if (request.kind !== 'bullets') return;
    await onApplied();
    update((d) => {
      const section = findSection(d, request.sectionId);
      if (!section || section.type === 'summary') return;
      for (const item of section.items) {
        if (item.id !== request.itemId || !('bullets' in item)) continue;
        for (const b of item.bullets) b.text = accepted.get(b.id) ?? b.text;
      }
    });
    toast.success(`${plural(accepted.size, 'bullet')} updated`);
  };

  return (
    <div className="space-y-3">
      <BulletReview rows={rows} onChange={setRows} />
      <div className="flex justify-end">
        <Button variant="primary" onClick={() => void apply()} disabled={!accepted.size}>
          Apply {plural(accepted.size, 'change')}
        </Button>
      </div>
    </div>
  );
}

function SkillsProposal({
  proposal,
  update,
  onApplied,
}: {
  proposal: Extract<Proposal, { kind: 'skills' }>;
  update: Update;
  onApplied: () => Promise<void>;
}) {
  const [organise, setOrganise] = useState(proposal.groups.length > 1);
  const [added, setAdded] = useState<Set<string>>(new Set());

  const apply = async () => {
    await onApplied();
    update((d) => {
      let section: Section | undefined = d.sections.find((s) => s.type === 'skills');
      if (!section) {
        d.sections.push({ id: crypto.randomUUID(), type: 'skills', title: 'Skills', visible: true, items: [] });
        section = d.sections.at(-1)!;
      }
      if (section.type !== 'skills') return;
      if (organise) section.items = proposal.groups.map((g) => ({ ...g, skills: [...g.skills] }));
      if (added.size) {
        let group = section.items.at(-1);
        if (!group) {
          group = { id: crypto.randomUUID(), name: '', skills: [] };
          section.items.push(group);
        }
        group.skills.push(...added);
      }
    });
    toast.success('Skills updated');
  };

  return (
    <div className="space-y-4">
      {proposal.groups.length > 0 && (
        <div className="space-y-2 rounded-lg border border-slate-200 p-3">
          <label className="flex items-center gap-2 text-[13px] font-semibold text-slate-800">
            <input type="checkbox" checked={organise} onChange={(e) => setOrganise(e.target.checked)} className="size-4 accent-brand-600" />
            Organise into groups
          </label>
          {proposal.groups.map((g) => (
            <p key={g.id} className="text-[13px] text-slate-600">
              {g.name && <strong className="text-slate-800">{g.name}: </strong>}
              {g.skills.join(', ')}
            </p>
          ))}
        </div>
      )}
      {proposal.suggestions.length > 0 ? (
        <fieldset className="space-y-2">
          <legend className="text-[13px] font-semibold text-slate-800">Mentioned in your experience but not listed. Tick only skills you really have:</legend>
          {proposal.suggestions.map((s) => (
            <label key={s.skill} className="flex items-start gap-2 text-[13px]">
              <input
                type="checkbox"
                className="mt-0.5 size-4 accent-brand-600"
                checked={added.has(s.skill)}
                onChange={(e) => {
                  const next = new Set(added);
                  if (e.target.checked) next.add(s.skill);
                  else next.delete(s.skill);
                  setAdded(next);
                }}
              />
              <span>
                <strong className="text-slate-800">{s.skill}</strong> <span className="text-slate-500">— from {s.evidence}</span>
              </span>
            </label>
          ))}
        </fieldset>
      ) : (
        <p className="text-[13px] text-slate-500">No unlisted skills were found in your experience descriptions.</p>
      )}
      <div className="flex justify-end">
        <Button variant="primary" onClick={() => void apply()} disabled={!organise && !added.size}>
          Apply
        </Button>
      </div>
    </div>
  );
}
