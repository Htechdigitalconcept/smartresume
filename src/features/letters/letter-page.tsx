import { ArrowDown, ArrowLeft, ArrowUp, Copy, Plus, RefreshCw, ShieldAlert, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router';
import { toast } from 'sonner';
import { DocumentPreview } from '@/components/resume/preview';
import { Button } from '@/components/ui/button';
import { Callout, Card, CardBody, CardHeader, EmptyState, Spinner } from '@/components/ui/card';
import { useConfirm } from '@/components/ui/confirm';
import { Field, Select, TextField, Textarea } from '@/components/ui/form';
import { useDocumentTitle } from '@/hooks/use-media-query';
import { hasConcerns } from '@/lib/ai/guard';
import { exportFileName } from '@/lib/export';
import { renderText } from '@/lib/export/text';
import { designSchema, LETTER_TONES, type CoverLetter, type JobPosting, type LetterTone, type Resume } from '@/lib/model/schema';
import { onChange } from '@/lib/storage/events';
import { getJob, getLetter, getResume, saveLetter } from '@/lib/storage/repo';
import { loadPreferences } from '@/lib/storage/settings';
import { debounce, errorMessage, plural } from '@/lib/utils';
import { buildLetterDocument, letterDate } from '@/lib/writing/letter';
import { BuiltinOffer } from '../ai/builtin-offer';
import { useAiProvider } from '../ai/use-ai';
import { ExportMenu } from '../export/export-menu';
import { generateLetter, letterConcerns } from './generate';
import { TONE_LABELS } from './letters-page';

interface Loaded {
  letter: CoverLetter;
  resume: Resume | null;
  job: JobPosting | null;
  locale: 'en-GB' | 'en-US';
}

export function LetterPage() {
  const { id = '' } = useParams();
  const [state, setState] = useState<{ id: string; data?: Loaded | null; error?: string }>({ id: '' });

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const letter = await getLetter(id);
        if (!letter) return active && setState({ id, data: null });
        const [resume, job, preferences] = await Promise.all([
          letter.resumeId ? getResume(letter.resumeId) : undefined,
          letter.jobId ? getJob(letter.jobId) : undefined,
          loadPreferences(),
        ]);
        if (active) setState({ id, data: { letter, resume: resume ?? null, job: job ?? null, locale: preferences.spelling } });
      } catch (error) {
        if (active) setState({ id, error: errorMessage(error) });
      }
    })();
    return () => {
      active = false;
    };
  }, [id]);

  useDocumentTitle(state.data?.letter.name ?? 'Cover letter');
  if (state.id !== id) return <Spinner />;
  if (!state.data) {
    return (
      <EmptyState icon={ShieldAlert} title="Cover letter not found" action={<Button asChild><Link to="/letters">All cover letters</Link></Button>}>
        {state.error}
      </EmptyState>
    );
  }
  return <LetterEditor key={id} {...state.data} />;
}

function createAutosave(updatedAt: string) {
  let savedAt = updatedAt;
  const save = debounce((value: CoverLetter) => {
    saveLetter(value).then(
      (stored) => (savedAt = stored.updatedAt),
      (e) => toast.error(errorMessage(e)),
    );
  }, 500);
  return {
    save,
    /** True once for each newer version written by someone else. */
    isNewer(stored: CoverLetter) {
      if (save.pending() || stored.updatedAt <= savedAt) return false;
      savedAt = stored.updatedAt;
      return true;
    },
  };
}

function LetterEditor({ letter: initial, resume, job, locale }: Loaded) {
  const [letter, setLetter] = useState(initial);
  const [busy, setBusy] = useState(false);
  const ai = useAiProvider();
  const confirm = useConfirm();
  const edited = useRef(false);

  // Autosave: debounced while typing, flushed when leaving the page.
  const [autosave] = useState(() => createAutosave(initial.updatedAt));
  const { save } = autosave;
  // Pick up changes made elsewhere (another tab or a sync) when nothing is waiting to be saved.
  useEffect(
    () =>
      onChange((topic) => {
        if (topic !== 'letters') return;
        void getLetter(initial.id).then((stored) => {
          if (!stored || !autosave.isNewer(stored)) return;
          edited.current = false;
          setLetter(stored);
        });
      }),
    [initial.id, autosave],
  );
  useEffect(() => {
    window.addEventListener('pagehide', save.flush);
    return () => {
      window.removeEventListener('pagehide', save.flush);
      save.flush();
    };
  }, [save]);

  const update = useCallback(
    (patch: Partial<CoverLetter>) => {
      edited.current = true;
      setLetter((current) => {
        const next = { ...current, ...patch };
        save(next);
        return next;
      });
    },
    [save],
  );

  const date = letterDate(new Date(), locale);
  const model = useMemo(() => buildLetterDocument(letter, resume, date), [letter, resume, date]);
  const design = resume?.design ?? designSchema.parse({});
  const concerns = useMemo(() => (resume && letter.source === 'ai' ? letterConcerns(letter, resume, job) : null), [letter, resume, job]);
  const words = letter.paragraphs.join(' ').split(/\s+/).filter(Boolean).length;

  const regenerate = async (mode: 'ai' | 'rules') => {
    if (!resume) return;
    if (edited.current && !(await confirm({ title: 'Replace the letter text?', description: 'Your current greeting, paragraphs and sign-off will be replaced.', confirmLabel: 'Replace' }))) return;
    setBusy(true);
    try {
      const generated = await generateLetter(letter, resume, job, mode === 'ai' ? ai.active : null);
      update(generated);
      edited.current = false;
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const setParagraph = (index: number, text: string) => update({ paragraphs: letter.paragraphs.map((p, i) => (i === index ? text : p)), source: letter.source });
  const reorder = (index: number, delta: number) => {
    const paragraphs = [...letter.paragraphs];
    const [p] = paragraphs.splice(index, 1);
    paragraphs.splice(index + delta, 0, p!);
    update({ paragraphs });
  };

  const copy = async () => {
    await navigator.clipboard.writeText(renderText({ ...model, blocks: model.blocks.filter((b) => b.type !== 'header') }));
    toast.success('Letter copied');
  };

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Button asChild variant="ghost" size="icon" aria-label="All cover letters">
          <Link to="/letters">
            <ArrowLeft />
          </Link>
        </Button>
        <input
          aria-label="Letter name"
          value={letter.name}
          onChange={(e) => update({ name: e.target.value })}
          className="min-w-0 flex-1 rounded-md bg-transparent px-1.5 py-1 text-xl font-semibold text-slate-900 outline-none hover:bg-slate-100 focus:bg-white"
        />
        <Button size="sm" onClick={() => void copy()}>
          <Copy /> Copy text
        </Button>
        <ExportMenu
          source={{
            model: () => model,
            design,
            fileName: (format) => exportFileName(resume?.profile.fullName || letter.name, `Cover_Letter_${letter.company}`, format),
            activity: `Downloaded cover letter “${letter.name}”`,
            resumeId: letter.resumeId,
          }}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,30rem)_minmax(0,1fr)]">
        <div className="space-y-4">
          {!resume && <Callout tone="warning">The resume this letter was written from no longer exists, so your contact details are not shown.</Callout>}
          <Card>
            <CardHeader title="Details" />
            <CardBody className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <TextField label="Job title" value={letter.role} onValue={(role) => update({ role })} />
              <TextField label="Company" value={letter.company} onValue={(company) => update({ company })} />
              <TextField
                label="Hiring manager"
                value={letter.hiringManager}
                onValue={(hiringManager) => update({ hiringManager })}
                placeholder="Optional"
              />
              <Field label="Tone">
                {(a11y) => (
                  <Select {...a11y} value={letter.tone} onChange={(e) => update({ tone: e.target.value as LetterTone })}>
                    {LETTER_TONES.map((tone) => (
                      <option key={tone} value={tone}>
                        {TONE_LABELS[tone]}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
              <Field label="Company address (optional)" className="sm:col-span-2">
                {(a11y) => <Textarea {...a11y} rows={2} value={letter.companyAddress} onChange={(e) => update({ companyAddress: e.target.value })} />}
              </Field>
              <Field label="Why this company?" className="sm:col-span-2">
                {(a11y) => <Textarea {...a11y} rows={2} value={letter.companyNotes} onChange={(e) => update({ companyNotes: e.target.value })} />}
              </Field>
              {resume && (
                <div className="flex flex-wrap gap-2 sm:col-span-2">
                  {ai.active && (
                    <Button variant="secondary" size="sm" loading={busy} onClick={() => void regenerate('ai')}>
                      {!busy && <RefreshCw />} Rewrite with AI
                    </Button>
                  )}
                  <Button size="sm" variant="outline" disabled={busy} onClick={() => void regenerate('rules')}>
                    <RefreshCw /> {ai.active ? 'Rule-based draft' : 'Regenerate draft'}
                  </Button>
                </div>
              )}
              {resume && ai.active && (
                <p className="text-xs text-slate-500 sm:col-span-2">
                  “Rewrite with AI” sends your resume, without your name or contact details, your notes and the job advert to {ai.sentTo}.
                </p>
              )}
              {resume && !ai.active && !ai.loading && (
                <div className="sm:col-span-2">
                  <BuiltinOffer fallback={null} />
                </div>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Letter" description={`${plural(words, 'word')} · 150–350 is a good length`} />
            <CardBody className="space-y-3">
              {concerns && hasConcerns(concerns) && (
                <Callout tone="warning" title="Check these before sending">
                  Not found in your resume or the job description: {[...concerns.newNumbers, ...concerns.newTerms].join(', ')}.
                </Callout>
              )}
              <TextField label="Greeting" value={letter.greeting} onValue={(greeting) => update({ greeting })} />
              {letter.paragraphs.map((paragraph, i) => (
                <div key={i} className="space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-[13px] font-medium text-slate-700">Paragraph {i + 1}</span>
                    <span>
                      <Button variant="ghost" size="icon-sm" aria-label={`Move paragraph ${i + 1} up`} disabled={i === 0} onClick={() => reorder(i, -1)}>
                        <ArrowUp />
                      </Button>
                      <Button variant="ghost" size="icon-sm" aria-label={`Move paragraph ${i + 1} down`} disabled={i === letter.paragraphs.length - 1} onClick={() => reorder(i, 1)}>
                        <ArrowDown />
                      </Button>
                      <Button variant="ghost" size="icon-sm" aria-label={`Delete paragraph ${i + 1}`} onClick={() => update({ paragraphs: letter.paragraphs.filter((_, j) => j !== i) })}>
                        <Trash2 />
                      </Button>
                    </span>
                  </div>
                  <Textarea aria-label={`Paragraph ${i + 1}`} value={paragraph} onChange={(e) => setParagraph(i, e.target.value)} />
                </div>
              ))}
              <Button size="sm" variant="ghost" onClick={() => update({ paragraphs: [...letter.paragraphs, ''] })}>
                <Plus /> Add paragraph
              </Button>
              <TextField label="Sign-off" value={letter.signOff} onValue={(signOff) => update({ signOff })} />
            </CardBody>
          </Card>
        </div>
        <div className="lg:sticky lg:top-4 lg:self-start">
          <DocumentPreview model={model} design={design} />
        </div>
      </div>
    </>
  );
}
