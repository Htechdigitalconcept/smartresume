import { CheckCircle2, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Callout, Card, CardBody, CardHeader, Spinner } from '@/components/ui/card';
import { proofreadFields, type ProofResult, type ProofSuggestion } from '@/lib/ai/proofread-fields';
import type { Resume } from '@/lib/model/schema';
import type { TextField } from '@/lib/writing/review';
import { errorMessage, plural } from '@/lib/utils';
import { BuiltinOffer } from '../ai/builtin-offer';
import { DiffText } from '../ai/diff-text';
import { useAiProvider } from '../ai/use-ai';

export type AiProofState = { status: 'idle' } | { status: 'running' } | { status: 'error'; message: string } | ({ status: 'done' } & ProofResult);

export function AiProofreading({
  fields,
  state,
  onState,
  change,
}: {
  fields: TextField[];
  state: AiProofState;
  onState: (next: AiProofState) => void;
  change: (recipe: (draft: Resume) => void) => Promise<boolean>;
}) {
  const ai = useAiProvider();

  const run = async () => {
    if (!ai.active) return;
    onState({ status: 'running' });
    try {
      onState({ status: 'done', ...(await proofreadFields(ai.active, fields)) });
    } catch (error) {
      onState({ status: 'error', message: errorMessage(error) });
    }
  };

  // Suggestions for lines that have changed since they were checked no longer apply.
  const current = new Map(fields.map((f) => [f.key, f]));
  const open = state.status === 'done' ? state.suggestions.filter((s) => current.get(s.key)?.text === s.before) : [];
  const safe = open.filter((s) => !s.caution);
  const [applying, setApplying] = useState(false);
  const apply = async (chosen: ProofSuggestion[]) => {
    if (applying) return;
    setApplying(true);
    try {
      const ok = await change((draft) => chosen.forEach((s) => current.get(s.key)?.apply(draft, s.after)));
      if (ok) toast.success(chosen.length > 1 ? 'All fixes applied' : 'Fix applied');
    } finally {
      setApplying(false);
    }
  };
  const dismiss = (key: string) => state.status === 'done' && onState({ ...state, suggestions: state.suggestions.filter((s) => s.key !== key) });

  return (
    <Card>
      <CardHeader
        icon={Sparkles}
        title="AI proofreading"
        description="Catches what rules miss, such as the wrong word or an awkward sentence."
        action={
          safe.length > 1 && (
            <Button size="sm" variant="secondary" loading={applying} onClick={() => void apply(safe)}>
              Fix all
            </Button>
          )
        }
      />
      <CardBody className="space-y-3">
        {ai.loading ? null : !ai.active ? (
          <BuiltinOffer />
        ) : state.status === 'running' ? (
          <Spinner label="Proofreading…" className="py-4" />
        ) : (
          <>
            {state.status === 'error' && <Callout tone="error">{state.message}</Callout>}
            {state.status === 'done' &&
              (open.length === 0 ? (
                <p className="flex items-center gap-2 text-sm text-emerald-700">
                  <CheckCircle2 className="size-4" aria-hidden /> Nothing left to fix from the AI’s check.
                </p>
              ) : (
                <ul className="space-y-3">
                  {open.map((s) => (
                    <li key={s.key} className="rounded-lg border border-slate-200 p-3">
                      <p className="mb-1 text-xs font-medium text-slate-500">{[s.where, s.reason].filter(Boolean).join(' · ')}</p>
                      <DiffText before={s.before} after={s.after} />
                      {s.caution && <p className="mt-1 text-xs font-medium text-amber-700">{s.caution} Check it before applying.</p>}
                      <div className="mt-2 flex gap-2">
                        <Button size="sm" variant="secondary" loading={applying} onClick={() => void apply([s])}>
                          Apply
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => dismiss(s.key)}>
                          Dismiss
                        </Button>
                      </div>
                    </li>
                  ))}
                </ul>
              ))}
            {state.status === 'done' && state.skipped > 0 && (
              <p className="text-xs text-slate-500">{plural(state.skipped, 'very long line')} not checked.</p>
            )}
            <div className="flex flex-wrap items-center gap-3">
              <Button size="sm" variant={state.status === 'idle' ? 'primary' : 'outline'} disabled={!fields.length} onClick={() => void run()}>
                {state.status === 'idle' ? 'Proofread with AI' : 'Check again'}
              </Button>
              <p className="text-xs text-slate-500">
                Sends your resume’s text lines, not your name or contact details, to {ai.sentTo}.
              </p>
            </div>
          </>
        )}
      </CardBody>
    </Card>
  );
}
