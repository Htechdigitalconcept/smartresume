import { ArrowLeft, Check, RefreshCw, ShieldAlert, Sparkles, Wand2 } from 'lucide-react';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Callout, Spinner } from '@/components/ui/card';
import { Input, Textarea } from '@/components/ui/form';
import { Dialog } from '@/components/ui/overlay';
import { addSkills, findItems, type Update } from '@/features/editor/actions';
import { factCheck, hasConcerns } from '@/lib/ai/guard';
import { MAX_COACH_ANSWERS } from '@/lib/ai/prompts';
import { coachTask, runTask } from '@/lib/ai/tasks';
import { bullet } from '@/lib/model/factory';
import type { ExperienceItem, Resume } from '@/lib/model/schema';
import { getJob, saveVersion } from '@/lib/storage/repo';
import { errorMessage, plural } from '@/lib/utils';
import { coachQuestions, namedTools, ruleBullets, type CoachReply } from '@/lib/writing/coach';
import { skillsAlreadyListed } from '@/lib/writing/skills';
import { BuiltinOffer } from '../ai/builtin-offer';
import { useAiProvider } from '../ai/use-ai';

export interface CoachTarget {
  sectionId: string;
  itemId: string;
}

interface Suggestion {
  text: string;
  picked: boolean;
  question: string;
  reply: string;
}

interface Results {
  source: 'ai' | 'rules';
  bullets: Suggestion[];
  skills: { name: string; picked: boolean }[];
}

interface Chat {
  /** answers by question id */
  answers: Record<string, string>;
  step: number;
  followUps: CoachReply[];
}

/** Typed answers survive closing the dialog, until the bullets are added. */
const saved = new Map<string, Chat>();

export function CoachDialog({ target, resume, update, onClose }: { target: CoachTarget | null; resume: Resume; update: Update; onClose: () => void }) {
  const section = resume.sections.find((s) => s.id === target?.sectionId);
  const item = section && (section.type === 'experience' || section.type === 'volunteer') ? section.items.find((i) => i.id === target?.itemId) : undefined;
  return (
    <Dialog
      open={Boolean(item)}
      onOpenChange={(open) => !open && onClose()}
      title="Achievement coach"
      description={item ? `${[item.title, item.organization].filter(Boolean).join(' at ') || 'This role'} — answer in your own words. Nothing changes until you add it.` : ''}
      className="max-w-2xl"
    >
      {item && target && <Coach key={item.id} target={target} item={item} resume={resume} update={update} onClose={onClose} />}
    </Dialog>
  );
}

function Coach({ target, item, resume, update, onClose }: { target: CoachTarget; item: ExperienceItem; resume: Resume; update: Update; onClose: () => void }) {
  const ai = useAiProvider();
  const questions = coachQuestions(item.current);
  const [chat, setChat] = useState<Chat>(() => saved.get(item.id) ?? { answers: {}, step: 0, followUps: [] });
  const [results, setResults] = useState<Results | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const controller = useRef<AbortController>(null);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    saved.set(item.id, chat);
    end.current?.scrollIntoView({ block: 'nearest' });
  }, [chat, item.id]);
  useEffect(() => () => controller.current?.abort(), []);

  const replies = (followUps = chat.followUps): CoachReply[] => [
    ...questions.flatMap((q) => {
      const answer = chat.answers[q.id]?.trim();
      return answer ? [{ id: q.id, question: q.question, answer }] : [];
    }),
    ...followUps,
  ];
  const answered = replies().length > 0;
  const existing = item.bullets.map((b) => b.text.trim()).filter(Boolean);
  const sourceText = (all: CoachReply[]) => [item.title, item.organization, ...existing, ...all.map((r) => r.answer)].join('\n');

  const write = async (mode: 'ai' | 'rules', followUps = chat.followUps) => {
    const all = replies(followUps);
    if (!all.length) return;
    setError('');
    setBusy(true);
    try {
      let bullets: { text: string; question?: string }[];
      let skills: string[];
      if (mode === 'rules' || !ai.active) {
        bullets = ruleBullets(all, item.current).map((text) => ({ text }));
        skills = namedTools(all);
        if (!bullets.length) throw new Error('Describe what you did in a full sentence or two, such as “I handled customer complaints”.');
      } else {
        controller.current = new AbortController();
        const job = resume.target.jobId ? await getJob(resume.target.jobId) : undefined;
        const task = coachTask({ title: item.title, organization: item.organization, current: item.current, answers: all, existing, job });
        const { data } = await runTask(ai.active, task, controller.current.signal);
        ({ bullets, skills } = data);
      }
      const source = sourceText(all);
      setResults({
        source: mode === 'rules' || !ai.active ? 'rules' : 'ai',
        bullets: bullets.map((b) => ({ text: b.text, picked: !hasConcerns(factCheck(source, b.text)), question: b.question?.trim() ?? '', reply: '' })),
        skills: [...new Set(skills.map((s) => s.trim()).filter(Boolean))]
          .filter((s) => !skillsAlreadyListed(resume, s))
          .map((name) => ({ name, picked: all.some((r) => r.answer.toLowerCase().includes(name.toLowerCase())) })),
      });
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const add = async (chosen: Results) => {
    const bullets = chosen.bullets.filter((b) => b.picked && b.text.trim()).map((b) => b.text.trim());
    const skills = chosen.skills.filter((s) => s.picked).map((s) => s.name);
    await saveVersion(resume, 'before-ai', 'Before adding coach suggestions');
    update((draft) => {
      const role = findItems(draft, target.sectionId)?.find((i) => i.id === target.itemId) as ExperienceItem | undefined;
      if (role) role.bullets = [...role.bullets.filter((b) => b.text.trim()), ...bullets.map((text) => bullet(text))];
      addSkills(draft, skills);
    });
    saved.delete(item.id);
    toast.success(`Added ${[bullets.length && plural(bullets.length, 'bullet point'), skills.length && plural(skills.length, 'skill')].filter(Boolean).join(' and ')}`);
    onClose();
  };

  if (busy) return <Spinner label="Writing your bullet points…" />;
  if (results) {
    return (
      <ResultList
        results={results}
        source={sourceText(replies())}
        numbers={chat.answers.numbers?.trim() ?? ''}
        canRewrite={replies().length < MAX_COACH_ANSWERS}
        onChange={setResults}
        onBack={() => setResults(null)}
        onAdd={() => void add(results)}
        onRewrite={() => {
          const extra = results.bullets
            .filter((b) => b.reply.trim())
            .map((b) => ({ id: 'follow-up' as const, question: b.question, answer: b.reply.trim() }));
          const followUps = [...chat.followUps, ...extra].slice(0, MAX_COACH_ANSWERS - (replies().length - chat.followUps.length));
          setChat({ ...chat, followUps });
          void write('ai', followUps);
        }}
      />
    );
  }

  const current = questions[chat.step];
  const answer = current ? (chat.answers[current.id] ?? '') : '';
  const next = () => setChat({ ...chat, step: chat.step + 1 });
  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      if (answer.trim()) next();
    }
  };

  return (
    <div className="space-y-4">
      <ol className="space-y-2" aria-label="Conversation">
        {questions.slice(0, chat.step + 1).map((q, i) => (
          <li key={q.id} className="space-y-2">
            <p className="max-w-[90%] rounded-2xl rounded-tl-sm bg-slate-100 px-3.5 py-2 text-sm text-slate-800">{q.question}</p>
            {i < chat.step && (
              <p className="ml-auto w-fit max-w-[90%] rounded-2xl rounded-tr-sm bg-brand-600 px-3.5 py-2 text-sm whitespace-pre-wrap text-white">
                {chat.answers[q.id]?.trim() || <span className="opacity-70">Skipped</span>}
              </p>
            )}
          </li>
        ))}
      </ol>

      {current ? (
        <div className="space-y-2">
          <Textarea
            aria-label="Your answer"
            key={current.id}
            autoFocus
            rows={2}
            maxLength={800}
            value={answer}
            placeholder={current.placeholder}
            onChange={(e) => setChat({ ...chat, answers: { ...chat.answers, [current.id]: e.target.value } })}
            onKeyDown={onKeyDown}
          />
          <div className="flex gap-2">
            {chat.step > 0 && (
              <Button size="sm" variant="ghost" onClick={() => setChat({ ...chat, step: chat.step - 1 })}>
                <ArrowLeft /> Back
              </Button>
            )}
            <Button size="sm" variant="secondary" className="ml-auto" onClick={next}>
              {answer.trim() ? 'Next' : 'Skip'}
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <p className="mr-auto text-sm text-slate-600">{answered ? 'That’s everything I need.' : 'Answer at least one question to get suggestions.'}</p>
          <Button size="sm" variant="ghost" onClick={() => setChat({ ...chat, step: chat.step - 1 })}>
            <ArrowLeft /> Back
          </Button>
        </div>
      )}

      {error && (
        <Callout
          tone="error"
          action={
            ai.active && (
              <Button size="sm" onClick={() => void write('rules')}>
                Use the built-in rules instead
              </Button>
            )
          }
        >
          {error}
        </Callout>
      )}
      {!ai.loading && !ai.active && (
        <BuiltinOffer
          fallback={
            <p className="text-xs text-slate-500">
              Without AI, the coach tidies your own sentences. For stronger wording, connect an AI provider in Settings.
            </p>
          }
        />
      )}

      <div className="border-t border-slate-100 pt-3">
        <Button variant="primary" disabled={!answered || ai.loading} onClick={() => void write('ai')}>
          {ai.active ? <Sparkles /> : <Wand2 />} {ai.active ? 'Write my bullet points' : 'Tidy up my answers'}
        </Button>
        {ai.active && (
          <p className="mt-2 text-xs text-slate-500">
            Your answers, this job’s title and bullets{resume.target.jobId ? ' and the target job advert' : ''} are sent to{' '}
            {ai.active.id === 'builtin' ? 'Cloudflare’s AI service' : ai.label}.
          </p>
        )}
      </div>
      <div ref={end} />
    </div>
  );
}

function ResultList({
  results,
  source,
  numbers,
  canRewrite,
  onChange,
  onBack,
  onAdd,
  onRewrite,
}: {
  results: Results;
  source: string;
  numbers: string;
  canRewrite: boolean;
  onChange: (next: Results) => void;
  onBack: () => void;
  onAdd: () => void;
  onRewrite: () => void;
}) {
  const set = (index: number, patch: Partial<Suggestion>) => onChange({ ...results, bullets: results.bullets.map((b, i) => (i === index ? { ...b, ...patch } : b)) });
  const count = results.bullets.filter((b) => b.picked).length;
  const skillCount = results.skills.filter((s) => s.picked).length;
  const replied = results.bullets.some((b) => b.reply.trim());

  return (
    <div className="space-y-4">
      {results.source === 'rules' && (
        <Callout tone="info">
          These are your own sentences, tidied by the built-in rules. Edit them before adding.
          {numbers && ` You mentioned: “${numbers}”. Work that into the bullet it belongs to.`}
        </Callout>
      )}
      <ul className="space-y-3">
        {results.bullets.map((b, i) => {
          const check = factCheck(source, b.text);
          return (
            <li key={i} className={`rounded-lg border p-3 ${b.picked ? 'border-brand-500 bg-brand-50/40' : 'border-slate-200'}`}>
              <div className="flex items-start gap-2.5">
                <input type="checkbox" aria-label={`Add bullet ${i + 1}`} checked={b.picked} onChange={(e) => set(i, { picked: e.target.checked })} className="mt-2.5 size-4 accent-brand-600" />
                <Textarea aria-label={`Suggested bullet ${i + 1}`} rows={2} value={b.text} onChange={(e) => set(i, { text: e.target.value.replace(/\n/g, ' ') })} className="flex-1" />
              </div>
              {hasConcerns(check) && (
                <p className="mt-1.5 flex items-start gap-1.5 text-xs font-medium text-amber-700">
                  <ShieldAlert className="mt-px size-3.5 shrink-0" aria-hidden />
                  Not in your answers: {[...check.newNumbers, ...check.newTerms].join(', ')}. Only keep these if they are true.
                </p>
              )}
              {b.question && canRewrite && (
                <label className="mt-2 block space-y-1">
                  <span className="text-xs text-slate-600">{b.question}</span>
                  <Input value={b.reply} maxLength={800} onChange={(e) => set(i, { reply: e.target.value })} placeholder="Optional" />
                </label>
              )}
            </li>
          );
        })}
      </ul>

      {results.skills.length > 0 && (
        <fieldset>
          <legend className="mb-1.5 text-[13px] font-semibold text-slate-800">Also add to Skills (only ones you really have)</legend>
          <div className="flex flex-wrap gap-2">
            {results.skills.map((skill, i) => (
              <button
                key={skill.name}
                type="button"
                aria-pressed={skill.picked}
                onClick={() => onChange({ ...results, skills: results.skills.map((s, n) => (n === i ? { ...s, picked: !s.picked } : s)) })}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[13px] ${skill.picked ? 'border-brand-500 bg-brand-50 text-brand-800' : 'border-slate-300 text-slate-700'}`}
              >
                {skill.picked && <Check className="size-3.5" aria-hidden />}
                {skill.name}
              </button>
            ))}
          </div>
        </fieldset>
      )}

      <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-3">
        <Button variant="ghost" onClick={onBack}>
          <ArrowLeft /> My answers
        </Button>
        {replied && (
          <Button variant="secondary" onClick={onRewrite}>
            <RefreshCw /> Rewrite with my replies
          </Button>
        )}
        <Button variant="primary" className="ml-auto" disabled={!count && !skillCount} onClick={onAdd}>
          {count ? `Add ${plural(count, 'bullet point')}` : `Add ${plural(skillCount, 'skill')}`}
        </Button>
      </div>
    </div>
  );
}
