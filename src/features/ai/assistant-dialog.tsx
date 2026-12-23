import { HelpCircle, RefreshCw, ShieldAlert, Sparkles, Wand2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Badge, Callout, Spinner } from '@/components/ui/card';
import { Textarea } from '@/components/ui/form';
import { Dialog } from '@/components/ui/overlay';
import { findSection, type AssistantRequest, type Update } from '@/features/editor/actions';
import type { FactCheck } from '@/lib/ai/guard';
import { PROVIDERS } from '@/lib/ai/providers';
import type { ActiveProvider } from '@/lib/ai/settings';
import type { JobPosting, Resume, Section } from '@/lib/model/schema';
import { getJob, saveVersion } from '@/lib/storage/repo';
import { errorMessage, plural } from '@/lib/utils';
import { BuiltinOffer } from './builtin-offer';
import { DiffText } from './diff-text';
import { buildProposal, type Proposal } from './proposals';
import { useAiProvider } from './use-ai';

const titles = { summary: 'Professional summary', bullets: 'Improve bullet points', skills: 'Organise skills' };

/** The coach has its own dialog. */
export type WritingRequest = Exclude<AssistantRequest, { kind: 'coach' }>;

function Concerns({ check }: { check: FactCheck | null }) {
  if (!check || (!check.newNumbers.length && !check.newTerms.length)) return null;
  return (
    <p className="flex items-start gap-1.5 text-xs font-medium text-amber-700">
      <ShieldAlert className="mt-px size-3.5 shrink-0" aria-hidden />
      Not found in your resume: {[...check.newNumbers, ...check.newTerms].join(', ')}. Only keep these if they are true.
    </p>
  );
}

const concerning = (check: FactCheck | null) => Boolean(check && (check.newNumbers.length || check.newTerms.length));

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
        <AssistantBody key={JSON.stringify(request)} request={request} resume={resume} update={update} onClose={onClose} active={ai.active} label={ai.label} />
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
}: {
  request: WritingRequest;
  resume: Resume;
  update: Update;
  onClose: () => void;
  active: ActiveProvider | null;
  label: string;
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
  const provider = !useRules && active ? PROVIDERS[active.id] : null;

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

      {provider && (
        <p className="text-xs text-slate-500">
          The text needed for this task is sent to {provider.id === 'builtin' ? 'Cloudflare’s AI service' : provider.label}. Your name and contact details are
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
  const [choice, setChoice] = useState(0);
  const [drafts, setDrafts] = useState(() => proposal.options.map((o) => o.text));

  const apply = async () => {
    await onApplied();
    update((d) => {
      const section = findSection(d, sectionId);
      if (section?.type === 'summary') section.content = drafts[choice]!.trim();
    });
    toast.success('Summary updated');
  };

  return (
    <div className="space-y-3">
      {proposal.current.trim() && (
        <div className="rounded-lg bg-slate-50 p-3">
          <p className="mb-1 text-xs font-semibold text-slate-500">Current</p>
          <p className="text-[13px] text-slate-600">{proposal.current}</p>
        </div>
      )}
      <fieldset className="space-y-3">
        <legend className="sr-only">Choose a summary</legend>
        {proposal.options.map((option, i) => (
          <label key={i} className={`block space-y-2 rounded-lg border p-3 ${choice === i ? 'border-brand-500 bg-brand-50/40' : 'border-slate-200'}`}>
            <span className="flex items-center gap-2 text-[13px] font-semibold text-slate-800">
              <input type="radio" name="summary" checked={choice === i} onChange={() => setChoice(i)} className="accent-brand-600" />
              Option {i + 1}
              <span className="font-normal text-slate-400">{plural(drafts[i]!.trim().split(/\s+/).length, 'word')}</span>
            </span>
            <Textarea aria-label={`Option ${i + 1} text`} value={drafts[i]} onChange={(e) => setDrafts(drafts.map((d, j) => (j === i ? e.target.value : d)))} onFocus={() => setChoice(i)} />
            <Concerns check={option.check} />
          </label>
        ))}
      </fieldset>
      <div className="flex justify-end">
        <Button variant="primary" onClick={() => void apply()} disabled={!drafts[choice]?.trim()}>
          Use option {choice + 1}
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
  const [rows, setRows] = useState(() => proposal.rows.map((r) => ({ ...r, use: r.text !== r.original && !concerning(r.check) })));
  const selected = rows.filter((r) => r.use);

  const apply = async () => {
    if (request.kind !== 'bullets') return;
    await onApplied();
    const texts = new Map(selected.map((r) => [r.id, r.text.trim()]));
    update((d) => {
      const section = findSection(d, request.sectionId);
      if (!section || section.type === 'summary') return;
      for (const item of section.items) {
        if (item.id !== request.itemId || !('bullets' in item)) continue;
        for (const b of item.bullets) b.text = texts.get(b.id) || b.text;
      }
    });
    toast.success(`${plural(selected.length, 'bullet')} updated`);
  };

  const patch = (index: number, value: Partial<(typeof rows)[number]>) => setRows(rows.map((r, i) => (i === index ? { ...r, ...value } : r)));

  return (
    <div className="space-y-3">
      {rows.map((row, i) => (
        <div key={row.id} className="space-y-2 rounded-lg border border-slate-200 p-3">
          <label className="flex items-center gap-2 text-[13px] font-semibold text-slate-800">
            <input type="checkbox" checked={row.use} onChange={(e) => patch(i, { use: e.target.checked })} className="size-4 accent-brand-600" />
            Apply to bullet {i + 1}
            {row.text === row.original && <span className="font-normal text-slate-400">· already clear</span>}
          </label>
          {row.text !== row.original && <DiffText before={row.original} after={row.text} />}
          <Textarea aria-label={`Suggested bullet ${i + 1}`} rows={2} value={row.text} onChange={(e) => patch(i, { text: e.target.value, use: true })} />
          {row.changes.length > 0 && <p className="text-xs text-slate-500">{row.changes.join(' · ')}</p>}
          <Concerns check={row.check} />
          {row.questions.map((q) => (
            <p key={q} className="flex items-start gap-1.5 text-xs text-sky-700">
              <HelpCircle className="mt-px size-3.5 shrink-0" aria-hidden />
              {q} Edit the line above to add it if you know.
            </p>
          ))}
        </div>
      ))}
      <div className="flex justify-end">
        <Button variant="primary" onClick={() => void apply()} disabled={!selected.length}>
          Apply {plural(selected.length, 'change')}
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
