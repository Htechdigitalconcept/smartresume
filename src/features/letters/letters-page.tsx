import { FileText, Mail, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Badge, Card, CardBody, EmptyState, PageHeader, Spinner } from '@/components/ui/card';
import { useConfirm } from '@/components/ui/confirm';
import { Field, Select, TextField, Textarea } from '@/components/ui/form';
import { useDocumentTitle } from '@/hooks/use-media-query';
import { useStored } from '@/hooks/use-stored';
import { useDeletionNote } from '@/hooks/use-sync';
import { createCoverLetter } from '@/lib/model/factory';
import { LETTER_TONES, type CoverLetter, type JobPosting, type LetterTone, type Resume } from '@/lib/model/schema';
import { deleteLetter, listJobs, listLetters, listResumes, logActivity, saveLetter } from '@/lib/storage/repo';
import { errorMessage, timeAgo } from '@/lib/utils';
import { BuiltinOffer } from '../ai/builtin-offer';
import { useAiProvider } from '../ai/use-ai';
import { generateLetter } from './generate';

export const TONE_LABELS: Record<LetterTone, string> = {
  professional: 'Professional',
  enthusiastic: 'Warm and enthusiastic',
  concise: 'Short and direct',
  formal: 'Formal',
};

export function LettersPage() {
  useDocumentTitle('Cover letters');
  const letters = useStored(['letters'], listLetters);
  const confirm = useConfirm();
  const deletionNote = useDeletionNote();

  const remove = async (letter: CoverLetter) => {
    const description = deletionNote ? `This cannot be undone.${deletionNote}` : undefined;
    if (await confirm({ title: `Delete “${letter.name}”?`, description, confirmLabel: 'Delete', danger: true })) await deleteLetter(letter.id);
  };

  return (
    <>
      <PageHeader
        title="Cover letters"
        description="Tailored drafts based only on what is in your resume."
        actions={
          <Button asChild variant="primary">
            <Link to="/letters/new">
              <Plus /> New cover letter
            </Link>
          </Button>
        }
      />
      {letters.loading ? (
        <Spinner />
      ) : !letters.data?.length ? (
        <EmptyState
          icon={Mail}
          title="No cover letters yet"
          action={
            <Button asChild variant="primary">
              <Link to="/letters/new">Write one</Link>
            </Button>
          }
        >
          Pick a resume and a job; you get an editable draft that sounds like you.
        </EmptyState>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {letters.data.map((letter) => (
            <Card key={letter.id} className="flex items-start gap-3 p-4">
              <FileText className="mt-0.5 size-5 shrink-0 text-brand-600" aria-hidden />
              <div className="min-w-0 flex-1">
                <Link to={`/letters/${letter.id}`} className="block truncate text-sm font-semibold text-slate-900 hover:underline">
                  {letter.name}
                </Link>
                <p className="truncate text-xs text-slate-500">
                  {[letter.role, letter.company].filter(Boolean).join(' · ') || 'No company yet'}
                </p>
                <p className="mt-2 flex items-center gap-2 text-xs text-slate-400">
                  <Badge>{letter.source === 'ai' ? 'AI draft' : 'Rule-based'}</Badge> {timeAgo(letter.updatedAt)}
                </p>
              </div>
              <Button variant="ghost" size="icon-sm" aria-label={`Delete ${letter.name}`} onClick={() => void remove(letter)}>
                <Trash2 />
              </Button>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}

export function NewLetterPage() {
  useDocumentTitle('New cover letter');
  const resumes = useStored(['resumes'], listResumes);
  const jobs = useStored(['jobs'], listJobs);
  if (resumes.loading || jobs.loading) return <Spinner />;
  if (!resumes.data?.length) {
    return (
      <EmptyState icon={FileText} title="Create a resume first" action={<Button asChild variant="primary"><Link to="/">Go to your resumes</Link></Button>}>
        The letter is written from the facts in your resume.
      </EmptyState>
    );
  }
  return <NewLetter resumes={resumes.data} jobs={jobs.data ?? []} />;
}

function NewLetter({ resumes, jobs }: { resumes: Resume[]; jobs: JobPosting[] }) {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const ai = useAiProvider();
  const initialJob = jobs.find((j) => j.id === params.get('job'));
  const [resumeId, setResumeId] = useState(params.get('resume') ?? resumes[0]!.id);
  const [form, setForm] = useState({
    jobId: initialJob?.id ?? '',
    company: initialJob?.company ?? '',
    role: initialJob?.title ?? '',
    hiringManager: '',
    companyNotes: '',
    tone: 'professional' as LetterTone,
  });
  const [busy, setBusy] = useState<'ai' | 'rules' | null>(null);
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));

  const chooseJob = (jobId: string) => {
    const job = jobs.find((j) => j.id === jobId);
    set({ jobId, ...(job ? { company: job.company, role: job.title } : {}) });
  };

  const create = async (mode: 'ai' | 'rules') => {
    const resume = resumes.find((r) => r.id === resumeId);
    if (!resume) return;
    setBusy(mode);
    try {
      const job = jobs.find((j) => j.id === form.jobId) ?? null;
      const base = createCoverLetter({
        ...form,
        resumeId,
        name: [form.role || 'Cover letter', form.company].filter(Boolean).join(' – '),
      });
      const generated = await generateLetter(base, resume, job, mode === 'ai' ? ai.active : null);
      const saved = await saveLetter({ ...base, ...generated });
      await logActivity('letter', `Wrote a cover letter${form.company ? ` for ${form.company}` : ''}`, resumeId);
      await navigate(`/letters/${saved.id}`, { replace: true });
    } catch (error) {
      toast.error(errorMessage(error));
      setBusy(null);
    }
  };

  return (
    <>
      <PageHeader title="New cover letter" description="The more you tell it about the job and company, the more specific it gets." />
      <Card className="max-w-2xl">
        <CardBody className="space-y-4">
          <Field label="Resume">
            {(a11y) => (
              <Select {...a11y} value={resumeId} onChange={(e) => setResumeId(e.target.value)}>
                {resumes.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          {jobs.length > 0 && (
            <Field label="Job description" hint="Used to mention the skills the employer asks for.">
              {(a11y) => (
                <Select {...a11y} value={form.jobId} onChange={(e) => chooseJob(e.target.value)}>
                  <option value="">None</option>
                  {jobs.map((j) => (
                    <option key={j.id} value={j.id}>
                      {[j.title, j.company].filter(Boolean).join(' · ') || 'Untitled job'}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          )}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <TextField label="Job title" value={form.role} onValue={(role) => set({ role })} />
            <TextField label="Company" value={form.company} onValue={(company) => set({ company })} />
            <TextField label="Hiring manager (optional)" value={form.hiringManager} onValue={(hiringManager) => set({ hiringManager })} placeholder="e.g. Mrs Bello" />
            <Field label="Tone">
              {(a11y) => (
                <Select {...a11y} value={form.tone} onChange={(e) => set({ tone: e.target.value as LetterTone })}>
                  {LETTER_TONES.map((tone) => (
                    <option key={tone} value={tone}>
                      {TONE_LABELS[tone]}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          </div>
          <Field label="Why this company? (optional)" hint="One or two sentences in your own words. The rule-based writer uses them exactly as written.">
            {(a11y) => (
              <Textarea {...a11y} rows={2} value={form.companyNotes} onChange={(e) => set({ companyNotes: e.target.value })} placeholder="e.g. I have used your app since 2023 and want to help more small businesses get paid." />
            )}
          </Field>
          <div className="flex flex-wrap gap-2 pt-1">
            {ai.active && (
              <Button variant="primary" loading={busy === 'ai'} disabled={busy !== null} onClick={() => void create('ai')}>
                Write with AI
              </Button>
            )}
            <Button variant={ai.active ? 'outline' : 'primary'} loading={busy === 'rules'} disabled={busy !== null} onClick={() => void create('rules')}>
              {ai.active ? 'Use rule-based draft' : 'Create draft'}
            </Button>
          </div>
          {ai.active && (
            <p className="text-xs text-slate-500">
              “Write with AI” sends your resume, without your name or contact details, your notes and the job advert to {ai.sentTo}.
            </p>
          )}
          {!ai.active && (
            <BuiltinOffer
              fallback={
                <p className="text-xs text-slate-500">
                  The built-in writer works offline. For more natural drafts, add an AI provider in{' '}
                  <Link to="/settings" className="font-medium text-brand-700 underline">
                    Settings
                  </Link>
                  .
                </p>
              }
            />
          )}
        </CardBody>
      </Card>
    </>
  );
}
