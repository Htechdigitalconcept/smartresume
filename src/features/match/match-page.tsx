import { BriefcaseBusiness, CheckCircle2, CircleDashed, FileEdit, Link2, LoaderCircle, Mail, MessageCircleQuestion, Plus, Save, Target, Trash2, XCircle } from 'lucide-react';
import { useDeferredValue, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Badge, Callout, Card, CardBody, CardHeader, EmptyState, Meter, PageHeader, ScoreRing, Spinner } from '@/components/ui/card';
import { useConfirm } from '@/components/ui/confirm';
import { Field, Input, Select, Switch, Textarea } from '@/components/ui/form';
import { useDocumentTitle } from '@/hooks/use-media-query';
import { useStored } from '@/hooks/use-stored';
import { useDeletionNote } from '@/hooks/use-sync';
import { STATUS_LABELS } from '@/lib/applications';
import { matchResume } from '@/lib/ats/match';
import { analyzeStuffing } from '@/lib/ats/stuffing';
import { applyWording, tailorResume, type ReviewedWording } from '@/lib/ats/tailor';
import { fetchJobFromLink } from '@/lib/jobs/client';
import { experienceItems } from '@/lib/model/query';
import { createJob } from '@/lib/model/factory';
import type { JobPosting, Resume } from '@/lib/model/schema';
import { deleteJob, getJob, listJobs, listResumes, logActivity, saveJob, saveResume, saveVersion } from '@/lib/storage/repo';
import { errorMessage, plural } from '@/lib/utils';
import { BuiltinOffer } from '../ai/builtin-offer';
import { useAiProvider } from '../ai/use-ai';
import { planTailoring, TailorDialog, type TailorPlan } from './tailor-dialog';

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
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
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
  const [edits, setEdits] = useState<Partial<Pick<JobPosting, 'title' | 'company' | 'description' | 'url'>>>({});
  const draft = { ...(job ?? blank), ...edits };
  const setDraft = (next: JobPosting) =>
    setEdits({ title: next.title, company: next.company, description: next.description, url: next.url });
  const [jobUrl, setJobUrl] = useState('');
  const [fetching, setFetching] = useState(false);
  const confirm = useConfirm();
  const deletionNote = useDeletionNote();
  const dirty =
    !job || draft.title !== job.title || draft.company !== job.company || draft.description !== job.description || draft.url !== job.url;

  const fetchFromLink = async () => {
    setFetching(true);
    try {
      const fetched = await fetchJobFromLink(jobUrl);
      setDraft({
        ...draft,
        title: fetched.title || draft.title,
        company: fetched.company || draft.company,
        description: fetched.text,
        url: jobUrl.trim(),
      });
      toast.success('Advert fetched — check it, then save and analyse.');
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setFetching(false);
    }
  };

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
        <div>
          <Field label="Or paste the job link">
            {(a11y) => (
              <div className="flex gap-2">
                <Input
                  {...a11y}
                  type="url"
                  value={jobUrl}
                  onChange={(e) => setJobUrl(e.target.value)}
                  placeholder="https://company.com/careers/…"
                  className="flex-1"
                />
                <Button loading={fetching} disabled={!jobUrl.trim()} onClick={() => void fetchFromLink()}>
                  {!fetching && <Link2 />} Fetch
                </Button>
              </div>
            )}
          </Field>
          <p className="mt-1 flex items-center gap-1 text-[11px] text-slate-400">
            {fetching && <LoaderCircle className="size-3 animate-spin" aria-hidden />} We read the advert from the page so you don't
            have to copy it. Some sites block this — then paste the text below.
          </p>
        </div>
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
  // Matching scans the whole advert against the skill lexicon (~tens of ms);
  // defer it so typing in the advert box never waits for the score.
  const deferredJob = useDeferredValue(job);
  const match = useMemo(() => matchResume(resume, deferredJob), [resume, deferredJob]);
  const stuffing = useMemo(() => analyzeStuffing(resume), [resume]);
  const ai = useAiProvider();
  const navigate = useNavigate();
  const [confirmed, setConfirmed] = useState<Set<string>>(new Set());
  const [reorderBullets, setReorderBullets] = useState(true);
  const [reorderSkills, setReorderSkills] = useState(true);
  const [useJobTitle, setUseJobTitle] = useState(false);
  const [rewriteSummary, setRewriteSummary] = useState(true);
  const [rewordBullets, setRewordBullets] = useState(true);
  const [reviewing, setReviewing] = useState<TailorPlan | null>(null);
  const [busy, setBusy] = useState(false);
  const latest = experienceItems(resume)[0];
  const canReword = Boolean(ai.active && latest?.bullets.some((b) => b.text.trim()));
  const jobTitle = job.title.trim();
  const addable = match.missing.filter((k) => k.kind !== 'soft');

  const save = async (copy: Resume, wording: ReviewedWording) => {
    const headline = useJobTitle ? jobTitle : undefined;
    const saved = await saveResume(applyWording(copy, { ...wording, headline }));
    await saveVersion(copy, 'before-tailor', 'Tailored copy with your own wording');
    await logActivity('tailor', `Tailored “${resume.name}” for ${job.title || 'a job'}`, saved.id);
    toast.success('Tailored copy created. Your original is unchanged.');
    await navigate(`/resumes/${saved.id}`);
  };

  const start = async () => {
    const copy = tailorResume(resume, job, [...match.matched, ...match.missing], { addSkills: [...confirmed], reorderBullets, reorderSkills });
    const bullets = rewordBullets && canReword;
    if (rewriteSummary || bullets) return setReviewing(planTailoring(copy, { summary: rewriteSummary, bullets }));
    setBusy(true);
    try {
      await save(copy, {});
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

      {stuffing.risk !== 'low' && (
        <Callout tone="warning" title={`Keyword stuffing risk: ${stuffing.risk}`}>
          {stuffing.issues[0]?.detail}{' '}
          {stuffing.stats.repeatedTerms.length > 0 &&
            `Repeated: ${stuffing.stats.repeatedTerms.slice(0, 3).map((r) => `“${r.term}” ×${r.count}`).join(', ')}. `}
          <Link to={`/resumes/${resume.id}/check`} className="font-medium underline">
            Open the stuffing guard
          </Link>{' '}
          for every finding.
        </Callout>
      )}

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

      {match.related.length > 0 && (
        <Card>
          <CardHeader
            title={`Related evidence (${match.related.length})`}
            description="Not the advert's exact words, but close enough to earn partial credit in the score above. Adding the exact term (only if true for you) earns the rest."
          />
          <CardBody>
            <ul className="space-y-2">
              {match.related.map((r) => (
                <li key={r.term} className="flex flex-wrap items-center gap-2 text-[13px]">
                  <Badge tone="amber">{r.term}</Badge>
                  <span className="text-slate-600">
                    you show “{r.evidence}” · {r.basis} · {Math.round(r.credit * 100)}% credit
                  </span>
                </li>
              ))}
            </ul>
          </CardBody>
        </Card>
      )}

      <Card>
        <CardHeader title="Tailor a copy" description="Your original stays exactly as it is." />
        <CardBody className="space-y-3">
          <Switch checked={rewriteSummary} onCheckedChange={setRewriteSummary} label="Suggest a professional summary for this job" description="You choose the wording before the copy is made." />
          <Switch
            checked={rewordBullets && canReword}
            disabled={!canReword}
            onCheckedChange={setRewordBullets}
            label="Suggest wording for the bullets in your latest job"
            description={
              canReword
                ? 'Rewrites what is there to suit the advert. You approve each one.'
                : ai.active
                  ? 'Add bullet points to your latest job first.'
                  : 'Needs AI.'
            }
          />
          <Switch
            checked={useJobTitle && Boolean(jobTitle)}
            disabled={!jobTitle}
            onCheckedChange={setUseJobTitle}
            label="Use the job title as your headline"
            description={`Only if it describes you truthfully.${resume.profile.headline.trim() ? ` It replaces “${resume.profile.headline.trim()}”.` : ''}`}
          />
          <Switch checked={reorderBullets} onCheckedChange={setReorderBullets} label="Put the most relevant bullets first" />
          <Switch checked={reorderSkills} onCheckedChange={setReorderSkills} label="Put the most relevant skills first" />
          <div className="flex flex-wrap gap-2 pt-1">
            <Button variant="primary" loading={busy} disabled={ai.loading} onClick={() => void start()}>
              <FileEdit /> {rewriteSummary || (rewordBullets && canReword) ? 'Review a tailored copy' : 'Create tailored copy'}{confirmed.size > 0 && ` with ${plural(confirmed.size, 'skill')}`}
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
          {ai.active && (rewriteSummary || rewordBullets) && (
            <p className="text-xs text-slate-500">
              For suggestions, the job advert and your resume, without your name or contact details, are sent to {ai.sentTo}.
            </p>
          )}
          {!ai.loading && !ai.active && <BuiltinOffer />}
          <p className="text-xs text-slate-500">In the copy, “Improve all” on any role suggests wording for its bullets too.</p>
        </CardBody>
      </Card>

      {reviewing && (
        <TailorDialog plan={reviewing} job={job} active={ai.active} onClose={() => setReviewing(null)} onCreate={(wording) => save(reviewing.copy, wording)} />
      )}
    </>
  );
}
