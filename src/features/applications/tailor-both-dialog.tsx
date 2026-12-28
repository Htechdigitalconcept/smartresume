/** One-click tailoring from a tracked job: tailored CV + cover letter in one run. */
import { CheckCircle2, Wand2 } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Callout, PremiumBadge, Spinner } from '@/components/ui/card';
import { Select } from '@/components/ui/form';
import { Dialog } from '@/components/ui/overlay';
import { usePremiumGate } from '@/hooks/use-premium-gate';
import { BuiltinOffer } from '../ai/builtin-offer';
import { tailorApplication } from '../ai/tailor-application';
import { useAiProvider, useBuiltinStatus } from '../ai/use-ai';
import { createCoverLetter } from '@/lib/model/factory';
import type { JobPosting, Resume } from '@/lib/model/schema';
import { logActivity, saveJob, saveLetter, saveResume, saveVersion } from '@/lib/storage/repo';
import { errorMessage } from '@/lib/utils';

type Phase = 'choose' | 'running' | 'done' | 'error';

export function TailorBothDialog({ job, resumes, onClose }: { job: JobPosting; resumes: Resume[]; onClose: () => void }) {
  const ai = useAiProvider();
  const status = useBuiltinStatus(ai.active?.id === 'builtin');
  const premiumGate = usePremiumGate({
    message: 'One-click tailoring with the built-in AI is a Premium perk — free with a free sign-in while Premium launches. Bringing your own API key stays free.',
  });
  const [resumeId, setResumeId] = useState(() => resumes.find((r) => r.id === job.resumeId)?.id ?? resumes[0]?.id ?? '');
  const [phase, setPhase] = useState<Phase>('choose');
  const [step, setStep] = useState('');
  const [error, setError] = useState('');
  const [result, setResult] = useState<{ resumeId: string; letterId: string; errors: string[] } | null>(null);
  const controllerRef = useRef<AbortController | null>(null);

  const resume = useMemo(() => resumes.find((r) => r.id === resumeId) ?? resumes[0], [resumes, resumeId]);
  const usingBuiltin = ai.active?.id === 'builtin';
  const credits = usingBuiltin ? status?.credits : undefined;

  const run = async () => {
    if (!resume) return;
    if (usingBuiltin && premiumGate(true)) return;
    const controller = new AbortController();
    controllerRef.current = controller;
    setPhase('running');
    setStep('Starting…');
    setError('');
    try {
      const tailored = await tailorApplication({ resume, job, active: ai.active, signal: controller.signal, onStep: setStep });
      if (controller.signal.aborted) return;
      await saveVersion(tailored.resume, 'before-tailor', 'One-click tailored copy');
      const saved = await saveResume(tailored.resume);
      let letterId = '';
      if (tailored.letter) {
        const letter = createCoverLetter({
          name: `Cover letter — ${[job.title, job.company].filter(Boolean).join(' at ') || 'application'}`,
          resumeId: saved.id,
          jobId: job.id,
          company: job.company,
          role: job.title,
          greeting: tailored.letter.greeting,
          paragraphs: tailored.letter.paragraphs,
          signOff: tailored.letter.signOff,
          source: tailored.letter.source,
        });
        letterId = (await saveLetter(letter)).id;
        await logActivity('letter', `Wrote a cover letter for ${job.company || job.title || 'an employer'}`, saved.id);
      }
      await saveJob({ ...job, resumeId: saved.id });
      await logActivity('tailor', `Tailored “${resume.name}” for ${job.title || 'a job'} (one-click)`, saved.id);
      setResult({ resumeId: saved.id, letterId, errors: tailored.errors });
      setPhase('done');
      toast.success('Tailored CV' + (letterId ? ' and cover letter are ready.' : ' is ready.'));
    } catch (caught) {
      if (controller.signal.aborted) return;
      setError(errorMessage(caught));
      setPhase('error');
    }
  };

  const cancel = () => {
    controllerRef.current?.abort();
    setPhase('choose');
  };

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && phase !== 'running') onClose();
        if (!open && phase === 'running') cancel();
      }}
      title="Tailor CV + cover letter"
      description={`One run rewords your summary and latest-job bullets for ${[job.title, job.company].filter(Boolean).join(' at ') || 'this job'}, then drafts the matching cover letter. Your original resume stays as it is.`}
      footer={
        phase === 'running' ? (
          <Button variant="ghost" onClick={cancel}>
            Cancel
          </Button>
        ) : phase === 'done' ? (
          <Button variant="primary" onClick={onClose}>
            Done
          </Button>
        ) : (
          <>
            <Button variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button variant="primary" loading={phase === 'error'} onClick={() => void run()} disabled={!resume}>
              <Wand2 />{' '}
              {usingBuiltin
                ? credits !== undefined
                  ? `Tailor both · uses up to 3 credits (${credits} left)`
                  : 'Tailor both with built-in AI'
                : ai.active
                  ? 'Tailor both with your AI'
                  : 'Tailor both (writing rules)'}{' '}
              <PremiumBadge />
            </Button>
          </>
        )
      }
    >
      {phase === 'choose' && (
        <div className="space-y-4">
          {resumes.length > 1 ? (
            <label className="block">
              <span className="mb-1 block text-sm font-medium text-slate-700">Resume to tailor</span>
              <Select value={resume?.id ?? ''} onChange={(e) => setResumeId(e.target.value)}>
                {resumes.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </Select>
            </label>
          ) : (
            resume && (
              <p className="text-sm text-slate-600">
                Tailoring <span className="font-medium text-slate-800">{resume.name}</span>. The tailored copy becomes the resume linked to this job.
              </p>
            )
          )}
          {!ai.active && (
            <>
              <Callout tone="info">
                No AI provider is connected, so this run uses the built-in writing rules. Turn on the built-in AI (or bring your own key in
                Settings) for wording matched to the advert.
              </Callout>
              <BuiltinOffer />
            </>
          )}
          {ai.active && (
            <p className="text-sm text-slate-600">
              {usingBuiltin ? (
                <>
                  Uses the built-in AI ({ai.sentTo})
                  {credits !== undefined ? ` — ${credits} credit${credits === 1 ? '' : 's'} left this month.` : '.'} Each step counts as one
                  request.
                </>
              ) : (
                <>
                  Uses your {ai.label} provider. Suggestions are fact-checked; anything doubtful keeps your original wording.
                </>
              )}
            </p>
          )}
          <p className="text-xs text-slate-500">
            Tip: after the run, skim the tailored copy in the editor before sending — one-click accepts the first safe suggestions, and you can
            still reword any line there.
          </p>
        </div>
      )}

      {phase === 'running' && (
        <div className="flex items-center gap-3 py-6" role="status">
          <Spinner />
          <p className="text-sm text-slate-700">{step || 'Working…'}</p>
        </div>
      )}

      {phase === 'error' && (
        <div className="space-y-3">
          <Callout tone="error">{error}</Callout>
          <p className="text-sm text-slate-600">Nothing was saved. Check your connection or AI settings, then try again.</p>
        </div>
      )}

      {phase === 'done' && result && (
        <div className="space-y-4">
          <p className="flex items-center gap-2 text-sm font-medium text-slate-800">
            <CheckCircle2 className="size-4 text-brand-600" aria-hidden /> Your tailored application is ready.
          </p>
          {result.errors.length > 0 && (
            <Callout tone="warning">
              <ul className="list-disc space-y-1 pl-4">
                {result.errors.map((e) => (
                  <li key={e}>{e}</li>
                ))}
              </ul>
            </Callout>
          )}
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="primary">
              <Link to={`/resumes/${result.resumeId}`}>Open tailored CV</Link>
            </Button>
            {result.letterId && (
              <Button asChild variant="secondary">
                <Link to={`/letters/${result.letterId}`}>Open cover letter</Link>
              </Button>
            )}
          </div>
          <p className="text-xs text-slate-500">The tailored CV is now the resume linked to this job in your tracker.</p>
        </div>
      )}
    </Dialog>
  );
}
