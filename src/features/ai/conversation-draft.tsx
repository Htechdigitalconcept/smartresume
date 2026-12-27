import { ChevronLeft, Mic, Send, SkipForward, Sparkles, Volume2, VolumeX } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent, type KeyboardEvent } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Callout, Spinner } from '@/components/ui/card';
import { Input, Textarea } from '@/components/ui/form';
import { Dialog } from '@/components/ui/overlay';
import { errorMessage } from '@/lib/utils';
import { factCheck } from '@/lib/ai/guard';
import {
  DRAFT_QUESTIONS,
  answeredPairs,
  answersToFacts,
  buildResumeFromDraft,
  ruleDraft,
  type DraftAnswers,
  type DraftData,
} from '@/lib/ai/draft';
import { draftTask, runTask } from '@/lib/ai/tasks';
import type { Resume, TemplateId } from '@/lib/model/schema';
import { createAndSaveResume } from '@/lib/storage/repo';
import { BuiltinOffer } from './builtin-offer';
import { useAiProvider } from './use-ai';
import { speak, stopSpeaking, useSpeechInput } from './use-speech';

/**
 * "Draft by conversation": a gentle spoken/typed intake that turns answers
 * into a first resume draft. AI (when connected) polishes the wording under
 * the usual fact-check guard; without one, the built-in rules simply
 * organize the person's own words. Either way the draft is reviewed and
 * editable before anything is saved.
 */
export function ConversationDraftDialog({
  open,
  onOpenChange,
  templateId,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  templateId: TemplateId;
  onCreated: (resume: Resume) => void;
}) {
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Draft by conversation"
      description="Answer a few questions — talk or type, whichever is easier. Review the draft before anything is saved."
      className="max-w-2xl"
    >
      {open && <ConversationBody templateId={templateId} onCreated={onCreated} onClose={() => onOpenChange(false)} />}
    </Dialog>
  );
}

type Phase = 'chat' | 'generating' | 'review';

function ConversationBody({
  templateId,
  onCreated,
  onClose,
}: {
  templateId: TemplateId;
  onCreated: (resume: Resume) => void;
  onClose: () => void;
}) {
  const ai = useAiProvider();
  const [answers, setAnswers] = useState<DraftAnswers>({});
  const [current, setCurrent] = useState(0);
  const [draftText, setDraftText] = useState('');
  const [speakOn, setSpeakOn] = useState(true);
  const [phase, setPhase] = useState<Phase>('chat');
  const [reviewDraft, setReviewDraft] = useState<DraftData | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [genError, setGenError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const appendSpoken = useCallback((text: string) => {
    setDraftText((prev) => (prev.trim() ? `${prev.trim()} ${text}` : text));
  }, []);
  const speech = useSpeechInput(appendSpoken);

  const question = DRAFT_QUESTIONS[current];
  const done = current >= DRAFT_QUESTIONS.length;

  // Read each new question aloud (this is an external system, so an effect fits).
  useEffect(() => {
    if (phase === 'chat' && speakOn && question) speak(question.question);
  }, [phase, speakOn, question]);

  useEffect(() => stopSpeaking, []);

  const generate = async (all: DraftAnswers) => {
    setPhase('generating');
    setGenError(null);
    speech.stop();
    stopSpeaking();
    try {
      let data: DraftData;
      const warns: string[] = [];
      if (ai.active) {
        const pairs = answeredPairs(all);
        const run = await runTask(ai.active, draftTask(pairs));
        data = run.data;
        const check = factCheck(
          answersToFacts(pairs),
          [data.summary, ...data.experience.flatMap((e) => e.bullets)].join('\n'),
        );
        if (check.newNumbers.length) warns.push(`Numbers that weren’t in your answers: ${check.newNumbers.join(', ')}`);
        if (check.newTerms.length) warns.push(`Skills or terms added beyond your answers: ${check.newTerms.join(', ')}`);
      } else {
        data = ruleDraft(all);
      }
      setReviewDraft(data);
      setWarnings(warns);
      setPhase('review');
    } catch (error) {
      setGenError(errorMessage(error));
      setPhase('chat');
    }
  };

  const advance = (value: string) => {
    if (!question) return;
    speech.stop();
    const next = { ...answers, [question.id]: value.trim() };
    setAnswers(next);
    setDraftText('');
    if (current + 1 >= DRAFT_QUESTIONS.length) void generate(next);
    else setCurrent(current + 1);
  };

  const send = (event: FormEvent) => {
    event.preventDefault();
    advance(draftText);
  };

  const onAnswerKey = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      advance(draftText);
    }
  };

  const back = () => {
    speech.stop();
    stopSpeaking();
    const previous = Math.max(0, current - 1);
    setDraftText(answers[DRAFT_QUESTIONS[previous].id] ?? '');
    setCurrent(previous);
  };

  const create = async () => {
    if (!reviewDraft) return;
    setCreating(true);
    try {
      const saved = await createAndSaveResume(
        buildResumeFromDraft(reviewDraft, templateId),
        'Drafted by conversation',
      );
      toast.success('Your draft resume is ready — make it yours in the editor.');
      onCreated(saved);
      onClose();
    } catch (error) {
      toast.error(errorMessage(error));
      setCreating(false);
    }
  };

  if (phase === 'generating') {
    return (
      <div className="flex items-center gap-3 py-10 text-sm text-slate-600">
        <Spinner /> Drafting your resume from your answers…
      </div>
    );
  }

  if (phase === 'review' && reviewDraft) {
    return (
      <ReviewDraft
        draft={reviewDraft}
        warnings={warnings}
        creating={creating}
        onChange={setReviewDraft}
        onBack={() => setPhase('chat')}
        onCreate={() => void create()}
      />
    );
  }

  const progress = Math.round((Math.min(current, DRAFT_QUESTIONS.length) / DRAFT_QUESTIONS.length) * 100);

  return (
    <div className="space-y-4">
      <div>
        <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
          <div className="h-full rounded-full bg-brand-600 transition-all" style={{ width: `${progress}%` }} />
        </div>
        <p className="mt-1.5 text-xs text-muted-foreground">
          Question {Math.min(current + 1, DRAFT_QUESTIONS.length)} of {DRAFT_QUESTIONS.length} — skip anything you’d
          rather add later.
        </p>
      </div>

      <div className="max-h-72 space-y-2.5 overflow-y-auto pr-1" aria-live="polite">
        {DRAFT_QUESTIONS.slice(0, current).map((q) => (
          <div key={q.id} className="space-y-1.5">
            <p className="max-w-[85%] rounded-2xl rounded-bl-md bg-slate-100 px-3.5 py-2.5 text-sm text-slate-700">{q.question}</p>
            <p className="ml-auto max-w-[85%] rounded-2xl rounded-br-md bg-brand-50 px-3.5 py-2.5 text-sm whitespace-pre-wrap text-slate-800">
              {answers[q.id]?.trim() ? answers[q.id] : <span className="text-slate-400">(skipped)</span>}
            </p>
          </div>
        ))}
        {!done && question && (
          <p className="max-w-[85%] rounded-2xl rounded-bl-md bg-slate-100 px-3.5 py-2.5 text-sm font-medium text-slate-800">
            {question.question}
          </p>
        )}
      </div>

      {genError && (
        <Callout tone="error" title="Drafting didn’t work">
          {genError} Your answers are kept — try again, or continue and we’ll organize them without AI.
        </Callout>
      )}

      {!done && question && (
        <form onSubmit={send} className="space-y-2">
          <label htmlFor="draft-answer" className="sr-only">Your answer</label>
          <Textarea
            id="draft-answer"
            value={draftText}
            onChange={(e) => setDraftText(e.target.value)}
            onKeyDown={onAnswerKey}
            rows={3}
            placeholder={question.placeholder ?? 'Type your answer…'}
            autoFocus
          />
          {speech.interim && <p className="text-sm text-slate-400 italic">“{speech.interim}”</p>}
          {speech.error && <p className="text-sm text-rose-600">{speech.error}</p>}
          {question.hint && <p className="text-xs text-slate-500">{question.hint}</p>}
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant={speech.listening ? 'primary' : 'outline'}
              size="sm"
              onClick={speech.toggle}
              disabled={!speech.supported}
              aria-pressed={speech.listening}
              title={speech.supported ? 'Answer by voice' : 'Voice input isn’t supported in this browser — typing works everywhere'}
              className={speech.listening ? 'animate-pulse' : undefined}
            >
              <Mic className="h-4 w-4" /> {speech.listening ? 'Listening… tap to stop' : 'Answer by voice'}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setSpeakOn((v) => !v)}
              aria-pressed={speakOn}
              title={speakOn ? 'Questions are read aloud — click to mute' : 'Read questions aloud'}
            >
              {speakOn ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
              {speakOn ? 'Voice on' : 'Voice off'}
            </Button>
            <span className="flex-1" />
            {current > 0 && (
              <Button type="button" variant="ghost" size="sm" onClick={back}>
                <ChevronLeft className="h-4 w-4" /> Back
              </Button>
            )}
            <Button type="button" variant="ghost" size="sm" onClick={() => advance('')}>
              <SkipForward className="h-4 w-4" /> Skip
            </Button>
            <Button type="submit" variant="primary" size="sm" disabled={!draftText.trim()}>
              <Send className="h-4 w-4" /> {current + 1 >= DRAFT_QUESTIONS.length ? 'Draft my resume' : 'Next'}
            </Button>
          </div>
        </form>
      )}

      <div className="space-y-1.5 text-xs text-slate-500">
        <p>
          {speech.supported
            ? 'Voice input uses your browser’s speech service; SmartResume records nothing.'
            : 'Voice input isn’t supported in this browser — typing works everywhere.'}
        </p>
        {ai.active ? (
          <p>
            Answers are sent to {ai.sentTo} to draft your CV — including the name and contact details you give here,
            since the draft needs them. You review and edit everything before it is saved.
          </p>
        ) : (
          <BuiltinOffer
            fallback={
              <p>
                No AI is connected, so your answers will be organized into a draft by the built-in rules (your own words,
                structured) — or connect AI in Settings for polished wording.
              </p>
            }
          />
        )}
      </div>
    </div>
  );
}

function ReviewDraft({
  draft,
  warnings,
  creating,
  onChange,
  onBack,
  onCreate,
}: {
  draft: DraftData;
  warnings: string[];
  creating: boolean;
  onChange: (draft: DraftData) => void;
  onBack: () => void;
  onCreate: () => void;
}) {
  const patch = (fields: Partial<DraftData>) => onChange({ ...draft, ...fields });
  const patchExperience = (index: number, fields: Partial<DraftData['experience'][number]>) =>
    patch({ experience: draft.experience.map((e, i) => (i === index ? { ...e, ...fields } : e)) });
  const patchSkills = (index: number, fields: Partial<DraftData['skills'][number]>) =>
    patch({ skills: draft.skills.map((g, i) => (i === index ? { ...g, ...fields } : g)) });
  const patchEducation = (index: number, fields: Partial<DraftData['education'][number]>) =>
    patch({ education: draft.education.map((e, i) => (i === index ? { ...e, ...fields } : e)) });

  const label = 'block text-sm font-medium text-slate-900';
  const inputCls = 'mt-1';

  return (
    <div className="space-y-4">
      <p className="text-sm font-medium text-slate-900">Here’s your first draft — fix anything that sounds off, then create it.</p>
      {warnings.length > 0 && (
        <Callout tone="warning" title="Check these against your answers">
          <ul className="list-disc space-y-1 pl-4">
            {warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </Callout>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="draft-fullname" className={label}>Full name</label>
          <Input id="draft-fullname" className={inputCls} value={draft.fullName} onChange={(e) => patch({ fullName: e.target.value })} />
        </div>
        <div>
          <label htmlFor="draft-headline" className={label}>Target role</label>
          <Input id="draft-headline" className={inputCls} value={draft.headline} onChange={(e) => patch({ headline: e.target.value })} />
        </div>
        <div>
          <label htmlFor="draft-email" className={label}>Email</label>
          <Input id="draft-email" type="email" className={inputCls} value={draft.email} onChange={(e) => patch({ email: e.target.value })} />
        </div>
        <div>
          <label htmlFor="draft-phone" className={label}>Phone</label>
          <Input id="draft-phone" className={inputCls} value={draft.phone} onChange={(e) => patch({ phone: e.target.value })} />
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="draft-location" className={label}>Location</label>
          <Input id="draft-location" className={inputCls} value={draft.location} onChange={(e) => patch({ location: e.target.value })} />
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="draft-summary" className={label}>Professional summary</label>
          <Textarea id="draft-summary" className={inputCls} rows={3} value={draft.summary} onChange={(e) => patch({ summary: e.target.value })} />
        </div>
      </div>

      {draft.experience.map((job, i) => (
        <div key={i} className="space-y-2 rounded-xl border border-slate-200 p-3">
          <div className="grid gap-2 sm:grid-cols-2">
            <div>
              <label htmlFor={`draft-job-title-${i}`} className={label}>Job title</label>
              <Input id={`draft-job-title-${i}`} className={inputCls} value={job.title} onChange={(e) => patchExperience(i, { title: e.target.value })} />
            </div>
            <div>
              <label htmlFor={`draft-job-org-${i}`} className={label}>Employer</label>
              <Input id={`draft-job-org-${i}`} className={inputCls} value={job.organization} onChange={(e) => patchExperience(i, { organization: e.target.value })} />
            </div>
          </div>
          <div>
            <label htmlFor={`draft-job-bullets-${i}`} className={label}>What you did and achieved (one line per bullet)</label>
            <Textarea
              id={`draft-job-bullets-${i}`}
              className={inputCls}
              rows={3}
              value={job.bullets.join('\n')}
              onChange={(e) => patchExperience(i, { bullets: e.target.value.split('\n').map((b) => b.trim()).filter(Boolean) })}
            />
          </div>
        </div>
      ))}

      {draft.skills.map((group, i) => (
        <div key={i} className="grid gap-2 sm:grid-cols-[10rem_1fr]">
          <div>
            <label htmlFor={`draft-skill-name-${i}`} className={label}>Skills group</label>
            <Input id={`draft-skill-name-${i}`} className={inputCls} value={group.name} onChange={(e) => patchSkills(i, { name: e.target.value })} />
          </div>
          <div>
            <label htmlFor={`draft-skill-list-${i}`} className={label}>Skills (comma-separated)</label>
            <Input
              id={`draft-skill-list-${i}`}
              className={inputCls}
              value={group.skills.join(', ')}
              onChange={(e) => patchSkills(i, { skills: e.target.value.split(',').map((s) => s.trim()).filter(Boolean) })}
            />
          </div>
        </div>
      ))}

      {draft.education.map((edu, i) => (
        <div key={i} className="grid gap-2 sm:grid-cols-3">
          <div>
            <label htmlFor={`draft-edu-degree-${i}`} className={label}>Degree</label>
            <Input id={`draft-edu-degree-${i}`} className={inputCls} value={edu.degree} onChange={(e) => patchEducation(i, { degree: e.target.value })} />
          </div>
          <div>
            <label htmlFor={`draft-edu-field-${i}`} className={label}>Course / field</label>
            <Input id={`draft-edu-field-${i}`} className={inputCls} value={edu.field} onChange={(e) => patchEducation(i, { field: e.target.value })} />
          </div>
          <div>
            <label htmlFor={`draft-edu-school-${i}`} className={label}>School</label>
            <Input id={`draft-edu-school-${i}`} className={inputCls} value={edu.school} onChange={(e) => patchEducation(i, { school: e.target.value })} />
          </div>
        </div>
      ))}

      <div className="flex items-center justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onBack} disabled={creating}>
          Back to answers
        </Button>
        <Button type="button" variant="primary" onClick={onCreate} loading={creating}>
          <Sparkles className="h-4 w-4" /> Create my resume
        </Button>
      </div>
    </div>
  );
}
