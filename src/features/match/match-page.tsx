import { BriefcaseBusiness, CheckCircle2, CircleDashed, FileEdit, Mail, MessageCircleQuestion, Plus, Save, Target, Trash2, XCircle } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Badge, Card, CardBody, CardHeader, EmptyState, Meter, PageHeader, ScoreRing, Spinner } from '@/components/ui/card';
import { useConfirm } from '@/components/ui/confirm';
import { Field, Input, Select, Switch, Textarea } from '@/components/ui/form';
import { useDocumentTitle } from '@/hooks/use-media-query';
import { useStored } from '@/hooks/use-stored';
import { useDeletionNote } from '@/hooks/use-sync';
import { STATUS_LABELS } from '@/lib/applications';
import { runTask, bulletsTask, summaryTask } from '@/lib/ai/tasks';
import { matchResume } from '@/lib/ats/match';
import { tailorResume } from '@/lib/ats/tailor';
import { useAiProvider } from '../ai/use-ai';
import { experienceItems } from '@/lib/model/query';
import { createJob } from '@/lib/model/factory';
import type { JobPosting, Resume } from '@/lib/model/schema';
import { deleteJob, getJob, listJobs, listResumes, logActivity, saveJob, saveResume, saveVersion } from '@/lib/storage/repo';
import { errorMessage, plural } from '@/lib/utils';

export function MatchPage() {
  useDocumentTitle('Job match');
  const resumes = useStored(['resumes'], listResumes);
  const jobs = useStored(['jobs'], listJobs);
  if (resumes.loading || jobs.loading) return <Spinner />;
  return <Matcher resumes={resumes.data ?? []} jobs={jobs.data ?? []} />;
}

function Matcher({ resumes, jobs }: { resumes: Resume[]; jobs: JobPosting[] }) {
  const [params, setParams] = useSearchParams();
  const resumeId = params.get('resume') ?? resumes[0]?.id ?? '';
  const jobId = params.get('job') || resumes.find((r) => r.id === resumeId)?.target.jobId || jobs[0]?.id || '';
  const job = jobs.find((j) => j.id === jobId);
  const resume = resumes.find((r) => r.id === resumeId);
  const select = (key: 'resume' | 'job', value: string) => {
    const next = new URLSearchParams(params);
    next.set(key, value);
    setParams(next, { replace: true });
  };

  return (
    <>
      <PageHeader
        title="Job match"
        description="Paste a job description to see which of its skills and requirements your resume already shows, then tailor a copy."
      />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
        <div className="space-y-4">
          {jobs.length > 0 && (
            <Field label="Saved job descriptions">
              {(a11y) => (
                <Select {...a11y} value={job?.id ?? 'new'} onChange={(e) => select('job', e.target.value)}>
                  {jobs.map((j) => (
                    <option key={j.id} value={j.id}>
                      {[j.title, j.company].filter(Boolean).join(' · ') || 'Untitled job'}
                    </option>
                  ))}
                  <option value="new">+ New job description</option>
                </Select>
              )}
            </Field>
          )}
          <JobForm key={job?.id ?? 'new'} job={job} onSaved={(id) => select('job', id)} />
        </div>

        <div className="space-y-4">
          {!resumes.length ? (
            <EmptyState icon={FileEdit} title="Create a resume first" action={<Button asChild variant="primary"><Link to="/">Go to your resumes</Link></Button>}>
              The match compares a job with one of your resumes.
            </EmptyState>
          ) : (
            <>
              <Field label="Resume to compare">
                {(a11y) => (
                  <Select {...a11y} value={resumeId} onChange={(e) => select('resume', e.target.value)}>
                    {resumes.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
              {job && resume ? (
                <Results key={`${job.id}:${resume.id}`} job={job} resume={resume} />
              ) : (
                <EmptyState icon={Target} title="Add a job description">
                  Paste the full advert, including requirements, then save it.
                </EmptyState>
              )}
            </>
          )}
        </div>
      </div>
    </>
  );
}

function JobForm({ job, onSaved }: { job?: JobPosting; onSaved: (id: string) => void }) {
  const [blank] = useState(createJob);
  // Only what was typed here; the rest follows the stored job, which sync or the tracker may change.
  const [edits, setEdits] = useState<Partial<Pick<JobPosting, 'title' | 'company' | 'description'>>>({});
  const draft = { ...(job ?? blank), ...edits };
  const setDraft = (next: JobPosting) => setEdits({ title: next.title, company: next.company, description: next.description });
  const confirm = useConfirm();
  const deletionNote = useDeletionNote();
  const dirty = !job || draft.title !== job.title || draft.company !== job.company || draft.description !== job.description;

  const save = async () => {
    const latest = job && (await getJob(job.id));
    const saved = await saveJob({ ...(latest ?? blank), ...edits });
    setEdits({});
    onSaved(saved.id);
    toast.success('Job saved');
  };
  const remove = async () => {
    const description = deletionNote ? `This cannot be undone.${deletionNote}` : undefined;
    if (job && (await confirm({ title: 'Delete this job description?', description, confirmLabel: 'Delete', danger: true }))) {
      await deleteJob(job.id);
      onSaved('new');
    }
  };

  return (
    <Card>
      <CardHeader title={job ? 'Job description' : 'New job description'} />
      <CardBody className="space-y-3">
        <Field label="Job title">
          {(a11y) => <Input {...a11y} value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} placeholder="e.g. Accounts Officer" />}
        </Field>
        <Field label="Company">
          {(a11y) => <Input {...a11y} value={draft.company} onChange={(e) => setDraft({ ...draft, company: e.target.value })} placeholder="e.g. Acme Nigeria Ltd" />}
        </Field>
        <Field label="Description and requirements">
          {(a11y) => (
            <Textarea
              {...a11y}
              rows={10}
              value={draft.description}
              onChange={(e) => setDraft({ ...draft, description: e.target.value })}
              placeholder="Paste the job advert here…"
              className="max-h-[50dvh]"
            />
          )}
        </Field>
        <div className="flex gap-2">
          <Button variant="primary" onClick={() => void save()} disabled={!draft.description.trim() || !dirty}>
            {job ? <Save /> : <Plus />} {job ? 'Save changes' : 'Save and analyse'}
          </Button>
          {job && (
            <Button variant="ghost" size="icon" aria-label="Delete job" className="ml-auto" onClick={() => void remove()}>
              <Trash2 />
            </Button>
          )}
        </div>
      </CardBody>
    </Card>
  );
}

function Results({ job, resume }: { job: JobPosting; resume: Resume }) {
  const match = useMemo(() => matchResume(resume, job), [resume, job]);
  const ai = useAiProvider();
  const navigate = useNavigate();
  const [confirmed, setConfirmed] = useState<Set<string>>(new Set());
  const [reorderBullets, setReorderBullets] = useState(true);
  const [reorderSkills, setReorderSkills] = useState(true);
  const [updateHeadline, setUpdateHeadline] = useState(true);
  const [rewriteSummary, setRewriteSummary] = useState(true);
  const [enrichExperience, setEnrichExperience] = useState(true);
  const [busy, setBusy] = useState(false);
  const addable = match.missing.filter((k) => k.kind !== 'soft');

  const tailor = async () => {
    setBusy(true);
    try {
      let summaryOverride: string | undefined;
      let addExperienceBullets: { itemId: string; bullets: string[] } | undefined;

      if (rewriteSummary) {
        if (ai.active) {
          try {
            const generated = await runTask(ai.active, summaryTask(resume, { job }));
            const first = generated.data.summaries[0];
            if (first?.trim()) summaryOverride = first.trim();
          } catch {
            // Fall through to rule-based summary below if AI fails.
          }
        }
        if (!summaryOverride) {
          const topSkills = [...confirmed, ...match.matched.map((k) => k.term)].slice(0, 4);
          const role = job.title.trim() || resume.profile.headline.trim() || 'professional';
          const company = job.company.trim() ? ` at ${job.company.trim()}` : '';
          summaryOverride = topSkills.length
            ? `Results-driven ${role} bringing proven strengths in ${topSkills.join(', ')}. Eager to contribute measurable impact${company}.`
            : `Results-driven ${role} focused on delivering strong outcomes aligned with the requirements${company}.`;
        }
      }

      if (enrichExperience && ai.active) {
        const latest = experienceItems(resume)[0];
        if (latest) {
          try {
            const currentBullets = latest.bullets.map((b) => b.text).filter(Boolean);
            const result = await runTask(
              ai.active,
              bulletsTask({
                title: latest.title,
                organization: latest.organization,
                current: latest.current,
                bullets: currentBullets,
                job,
              }),
            );
            const suggested = result.data.bullets.map((b) => b.improved.trim()).filter(Boolean);
            if (suggested.length) {
              addExperienceBullets = { itemId: latest.id, bullets: suggested.slice(0, 2) };
            }
          } catch {
            // Keep existing bullets intact if AI call fails.
          }
        }
      }

      const copy = tailorResume(resume, job, [...match.matched, ...match.missing], {
        addSkills: [...confirmed],
        reorderBullets,
        reorderSkills,
        updateHeadline,
        summaryOverride,
        addExperienceBullets,
      });
      const saved = await saveResume(copy);
      await saveVersion(saved, 'before-tailor', 'Tailored copy, before edits');
      await logActivity('tailor', `Tailored “${resume.name}” for ${job.title || 'a job'}`, saved.id);
      toast.success('Tailored copy created. Your original is unchanged.');
      await navigate(`/resumes/${saved.id}`);
    } catch (error) {
      toast.error(errorMessage(error));
      setBusy(false);
    }
  };

  const toggle = (term: string) => {
    const next = new Set(confirmed);
    if (!next.delete(term)) next.add(term);
    setConfirmed(next);
  };

  return (
    <>
      <Card>
        <CardBody className="flex flex-col items-center gap-5 sm:flex-row">
          <ScoreRing score={match.score} size={112} label="Job match score" />
          <div className="w-full flex-1 space-y-3">
            {match.parts.map((part) => (
              <div key={part.label}>
                <div className="mb-1 flex justify-between text-[13px]">
                  <span>{part.label}</span>
                  <span className="text-slate-500">{part.detail}</span>
                </div>
                <Meter value={part.score} label={part.label} />
              </div>
            ))}
            {!match.parts.length && <p className="text-sm text-slate-500">No keywords were found in this description.</p>}
            <p className="text-xs text-slate-500">An estimate of keyword coverage — it is not the employer’s score and cannot promise an interview.</p>
          </div>
        </CardBody>
      </Card>

      {match.requirements.length > 0 && (
        <Card>
          <CardHeader title="Stated requirements" />
          <ul className="divide-y divide-slate-100 px-4 sm:px-5">
            {match.requirements.map((r) => (
              <li key={r.label} className="flex items-start gap-3 py-3">
                {r.met ? (
                  <CheckCircle2 className="mt-0.5 size-4.5 shrink-0 text-emerald-500" aria-label="Met" />
                ) : (
                  <XCircle className="mt-0.5 size-4.5 shrink-0 text-amber-500" aria-label="Not found" />
                )}
                <div>
                  <p className="text-sm font-medium text-slate-800">{r.label}</p>
                  <p className="text-[13px] text-slate-500">{r.detail}</p>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card>
        <CardHeader title={`Missing (${match.missing.length})`} description="Tick the ones you genuinely have to add them to your tailored copy. Never list skills you don't have." />
        <CardBody>
          {addable.length === 0 && match.missing.length === 0 ? (
            <p className="text-sm text-emerald-700">Your resume mentions everything detected.</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {addable.map((k) => (
                <button
                  key={k.term}
                  type="button"
                  aria-pressed={confirmed.has(k.term)}
                  onClick={() => toggle(k.term)}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[13px] ${
                    confirmed.has(k.term) ? 'border-brand-500 bg-brand-50 text-brand-800' : 'border-slate-300 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {confirmed.has(k.term) ? <CheckCircle2 className="size-3.5" aria-hidden /> : <CircleDashed className="size-3.5" aria-hidden />}
                  {k.term}
                  {k.optional && <span className="text-slate-400">· nice to have</span>}
                </button>
              ))}
              {match.missing
                .filter((k) => k.kind === 'soft')
                .map((k) => (
                  <Badge key={k.term} title="Show this through an achievement rather than listing it">
                    {k.term}
                  </Badge>
                ))}
            </div>
          )}
        </CardBody>
      </Card>

      <Card>
        <CardHeader title={`Already covered (${match.matched.length})`} />
        <CardBody className="flex flex-wrap gap-1.5">
          {match.matched.map((k) => (
            <Badge key={k.term} tone="green">
              {k.term}
            </Badge>
          ))}
          {!match.matched.length && <p className="text-sm text-slate-500">Nothing yet.</p>}
          {match.alternatives.length > 0 && (
            <p className="w-full pt-1 text-xs text-slate-500">
              Also fine: {match.alternatives.map((a) => `${a.term} (the advert accepts ${a.covered}, which you show)`).join('; ')}.
            </p>
          )}
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Tailor a copy" description="Your original stays exactly as it is." />
        <CardBody className="space-y-3">
          <Switch checked={updateHeadline} onCheckedChange={setUpdateHeadline} label="Update resume headline to match the job title" />
          <Switch checked={rewriteSummary} onCheckedChange={setRewriteSummary} label="Rewrite professional summary for this job post" />
          <Switch
            checked={enrichExperience}
            onCheckedChange={setEnrichExperience}
            label={
              ai.active
                ? 'Add job-related task bullets to latest experience (keeps title & company)'
                : 'Add job-related task bullets to latest experience (requires AI)'
            }
          />
          <Switch checked={reorderBullets} onCheckedChange={setReorderBullets} label="Put the most relevant bullets first" />
          <Switch checked={reorderSkills} onCheckedChange={setReorderSkills} label="Put the most relevant skills first" />
          <div className="flex flex-wrap gap-2 pt-1">
            <Button variant="primary" loading={busy} onClick={() => void tailor()}>
              <FileEdit /> Create tailored copy{confirmed.size > 0 && ` with ${plural(confirmed.size, 'skill')}`}
            </Button>
            <Button asChild>
              <Link to={`/letters/new?resume=${resume.id}&job=${job.id}`}>
                <Mail /> Write a cover letter
              </Link>
            </Button>
            <Button asChild>
              <Link to={`/interview/${job.id}?resume=${resume.id}`}>
                <MessageCircleQuestion /> Interview prep
              </Link>
            </Button>
            <Button asChild variant="ghost">
              <Link to={`/applications?job=${job.id}`}>
                <BriefcaseBusiness /> {job.status === 'saved' ? 'Track this application' : `Tracked: ${STATUS_LABELS[job.status]}`}
              </Link>
            </Button>
          </div>
          <p className="text-xs text-slate-500">
            In the copy, use “Improve all” on any role to reword bullets for this job with the writing assistant.
          </p>
        </CardBody>
      </Card>
    </>
  );
}
