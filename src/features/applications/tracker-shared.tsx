/** Shared tracker pieces: status tones, the resume/letter library type, save-on-blur fields. */

import { useEffect, useRef, useState, type ComponentProps } from 'react';
import { type Tone } from '@/components/ui/card';
import { Input, Textarea } from '@/components/ui/form';
import { type ApplicationStatus, type CoverLetter, type JobPosting, type Resume } from '@/lib/model/schema';
import { getJob, getResume, saveJob, saveVersion } from '@/lib/storage/repo';
export const TONES: Record<ApplicationStatus, Tone> = { saved: 'neutral', applied: 'brand', interview: 'amber', offer: 'green', closed: 'neutral' };

export interface Library {
  resumes: Resume[];
  letters: CoverLetter[];
}

/** Saves only what changed onto the latest copy, keeping a copy of the resume that was sent. */
export async function changeJob(id: string, change: (job: JobPosting) => JobPosting, library: Library) {
  const current = await getJob(id);
  if (!current) return;
  const next = change(current);
  const sent =
    library.resumes.find((r) => r.id === next.resumeId) ??
    (next.resumeId ? await getResume(next.resumeId) : undefined);
  const newlySent = next.status !== 'saved' && sent && (current.status === 'saved' || current.resumeId !== next.resumeId);
  if (newlySent) next.sentVersionId = (await saveVersion(sent, 'manual', `Sent to ${next.company || next.title || 'an employer'}`)).id;
  else if (next.status === 'saved' || !next.resumeId) next.sentVersionId = '';
  await saveJob(next);
}

/** Keeps what is being typed locally and saves it when the field is left. */
export function useDraft(value: string, commit: (next: string) => void) {
  const [draft, setDraft] = useState(value);
  const [seen, setSeen] = useState(value);
  if (value !== seen) {
    // Changed elsewhere, for example by sync.
    setSeen(value);
    setDraft(value);
  }
  const latest = useRef({ draft, value, commit });
  useEffect(() => {
    latest.current = { draft, value, commit };
  });
  const flush = () => {
    const { draft, value, commit } = latest.current;
    if (draft !== value) commit(draft);
  };
  useEffect(() => () => flush(), []);
  return { value: draft, onChange: (next: string) => setDraft(next), onBlur: flush };
}

export function SavedInput({ value, commit, ...props }: Omit<ComponentProps<typeof Input>, 'value' | 'onChange' | 'onBlur'> & { value: string; commit: (next: string) => void }) {
  const draft = useDraft(value, commit);
  return <Input {...props} value={draft.value} onChange={(e) => draft.onChange(e.target.value)} onBlur={draft.onBlur} />;
}

export function SavedTextarea({ value, commit, ...props }: Omit<ComponentProps<typeof Textarea>, 'value' | 'onChange' | 'onBlur'> & { value: string; commit: (next: string) => void }) {
  const draft = useDraft(value, commit);
  return <Textarea {...props} value={draft.value} onChange={(e) => draft.onChange(e.target.value)} onBlur={draft.onBlur} />;
}
