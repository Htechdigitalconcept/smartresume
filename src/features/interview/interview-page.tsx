import { ArrowLeft, Copy, MessageCircleQuestion, ShieldAlert, Sparkles, Wand2 } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Callout, Card, CardBody, CardHeader, EmptyState, PageHeader, Spinner } from '@/components/ui/card';
import { Field, Select, Textarea } from '@/components/ui/form';
import { useDocumentTitle } from '@/hooks/use-media-query';
import { useStored } from '@/hooks/use-stored';
import { factCheck, hasConcerns } from '@/lib/ai/guard';
import { interviewTask, resumeFacts, runTask } from '@/lib/ai/tasks';
import { jobLabel } from '@/lib/applications';
import { nowIso } from '@/lib/model/ids';
import { resumeToPlainText } from '@/lib/model/query';
import type { InterviewPrep, JobPosting, Resume } from '@/lib/model/schema';
import { getJob, listResumes, saveJob } from '@/lib/storage/repo';
import { errorMessage, timeAgo } from '@/lib/utils';
import { commonQuestions } from '@/lib/writing/interview';
import { BuiltinOffer } from '../ai/builtin-offer';
import { useAiProvider } from '../ai/use-ai';

export function InterviewPage() {
  const { id = '' } = useParams();
  const job = useStored(['jobs'], () => getJob(id), [id]);
  const resumes = useStored(['resumes'], listResumes);
  useDocumentTitle('Interview prep');

  if (job.loading || resumes.loading) return <Spinner />;
  if (!job.data) {
    return (
      <EmptyState icon={MessageCircleQuestion} title="Job not found" action={<Button asChild variant="primary"><Link to="/applications">Back to applications</Link></Button>}>
        {job.error?.message}
      </EmptyState>
    );
  }
  return <Prep key={job.data.id} job={job.data} resumes={resumes.data ?? []} />;
}

/** Saves only what changed, onto the latest copy of the job. */
async function updateJob(id: string, patch: Partial<JobPosting>) {
  const latest = await getJob(id);
  if (latest) await saveJob({ ...latest, ...patch });
}

function Prep({ job, resumes }: { job: JobPosting; resumes: Resume[] }) {
  const ai = useAiProvider();
  const [params, setParams] = useSearchParams();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [advert, setAdvert] = useState('');
  const wanted = [params.get('resume'), job.interview?.resumeId, job.resumeId, resumes.find((r) => r.target.jobId === job.id)?.id];
  const resume = wanted.map((id) => resumes.find((r) => r.id === id)).find(Boolean) ?? resumes[0];
  const prep = job.interview;

  const select = (id: string) => {
    const next = new URLSearchParams(params);
    next.set('resume', id);
    setParams(next, { replace: true });
  };

  const prepare = async (mode: 'ai' | 'rules') => {
    if (!resume) return;
    setBusy(true);
    setError('');
    try {
      const useAi = mode === 'ai' && ai.active;
      const questions = useAi ? (await runTask(ai.active!, interviewTask(resume, job))).data.questions : commonQuestions(resume, job);
      const next: InterviewPrep = { resumeId: resume.id, createdAt: nowIso(), source: useAi ? 'ai' : 'rules', questions };
      await updateJob(job.id, { interview: next });
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const used = resumes.find((r) => r.id === prep?.resumeId);
  const source = used ? [resumeFacts(used, 20000), resumeToPlainText(used), job.title, job.company, job.description].join('\n') : '';

  const copy = async () => {
    const text = prep!.questions.map((q, i) => [`${i + 1}. ${q.question}`, ...q.points.map((p) => `   - ${p}`)].join('\n')).join('\n\n');
    await navigator.clipboard.writeText(`Interview prep: ${jobLabel(job)}\n\n${text}`);
    toast.success('Copied');
  };

  return (
    <>
      <Button asChild variant="link" size="inline" className="mb-3">
        <Link to={`/applications?job=${job.id}`}>
          <ArrowLeft /> Applications
        </Link>
      </Button>
      <PageHeader title="Interview prep" description={`${jobLabel(job)}. Likely questions, with talking points from your own experience.`} />

      <div className="max-w-3xl space-y-4">
        {!job.description.trim() ? (
          <Card>
            <CardHeader title="Add the job advert" description="The questions come from what it asks for." />
            <CardBody className="space-y-3">
              <Field label="Job advert">{(a11y) => <Textarea {...a11y} rows={8} value={advert} onChange={(e) => setAdvert(e.target.value)} placeholder="Paste the advert or the job description here…" />}</Field>
              <Button variant="primary" disabled={!advert.trim()} onClick={() => void updateJob(job.id, { description: advert.trim() })}>
                Save advert
              </Button>
            </CardBody>
          </Card>
        ) : !resume ? (
          <EmptyState icon={MessageCircleQuestion} title="Create a resume first" action={<Button asChild variant="primary"><Link to="/">Go to your resumes</Link></Button>}>
            The talking points come from your resume.
          </EmptyState>
        ) : (
          <Card>
            <CardBody className="space-y-3">
              <Field label="Resume to draw on">
                {(a11y) => (
                  <Select {...a11y} value={resume.id} onChange={(e) => select(e.target.value)}>
                    {resumes.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
              {!ai.loading && !ai.active && <BuiltinOffer fallback={<p className="text-xs text-slate-500">For questions written for this advert, connect an AI provider in Settings.</p>} />}
              {busy ? (
                <Spinner label="Preparing your questions…" className="py-4" />
              ) : (
                <div className="flex flex-wrap gap-2">
                  {ai.active && (
                    <Button variant="primary" onClick={() => void prepare('ai')}>
                      <Sparkles /> {prep ? 'Prepare again with AI' : 'Prepare my questions'}
                    </Button>
                  )}
                  <Button variant={ai.active ? 'outline' : 'primary'} disabled={ai.loading} onClick={() => void prepare('rules')}>
                    <Wand2 /> {ai.active ? 'Use common questions' : prep ? 'Prepare again' : 'Show common questions'}
                  </Button>
                </div>
              )}
              {ai.active && (
                <p className="text-xs text-slate-500">
                  The job advert and your resume, without your name or contact details, are sent to {ai.active.id === 'builtin' ? 'Cloudflare’s AI service' : ai.label}.
                </p>
              )}
              {error && <Callout tone="error">{error}</Callout>}
            </CardBody>
          </Card>
        )}

        {prep && prep.questions.length > 0 && (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <p className="mr-auto text-xs text-slate-500">
                {prep.source === 'ai' ? 'Written by AI' : 'Common questions'} from “{used?.name ?? 'a deleted resume'}”, {timeAgo(prep.createdAt)}. Practise aloud, and say only what is true.
              </p>
              <Button size="sm" onClick={() => void copy()}>
                <Copy /> Copy all
              </Button>
            </div>
            <ol className="space-y-3">
              {prep.questions.map((q, i) => {
                const check = source && prep.source === 'ai' ? factCheck(source, q.points.join('\n')) : null;
                return (
                  <li key={i}>
                    <Card>
                      <CardBody>
                        <h2 className="text-sm font-semibold text-slate-900">
                          {i + 1}. {q.question}
                        </h2>
                        {q.why && <p className="mt-0.5 text-xs text-slate-500">{q.why}</p>}
                        <ul className="mt-2 list-disc space-y-1 pl-5 text-[13px] text-slate-700">
                          {q.points.map((point, n) => (
                            <li key={n}>{point}</li>
                          ))}
                        </ul>
                        {check && hasConcerns(check) && (
                          <p className="mt-2 flex items-start gap-1.5 text-xs font-medium text-amber-700">
                            <ShieldAlert className="mt-px size-3.5 shrink-0" aria-hidden />
                            Not in your resume or the advert: {[...check.newNumbers, ...check.newTerms].join(', ')}. Don’t say it unless it’s true.
                          </p>
                        )}
                      </CardBody>
                    </Card>
                  </li>
                );
              })}
            </ol>
          </>
        )}
      </div>
    </>
  );
}
