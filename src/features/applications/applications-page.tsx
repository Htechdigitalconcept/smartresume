/** Applications tracker page: loads jobs/contacts, then hands over to the Tracker. */

import { useMemo } from 'react';
import { toast } from 'sonner';
import { Spinner } from '@/components/ui/card';
import { useDocumentTitle } from '@/hooks/use-media-query';
import { useStored } from '@/hooks/use-stored';
import { listJobs, listLetters, listResumes } from '@/lib/storage/repo';
import { loadPreferences, savePreferences } from '@/lib/storage/settings';
import { errorMessage } from '@/lib/utils';
import { Tracker } from './tracker';
import type { Library } from './tracker-shared';
export function ApplicationsPage() {
  useDocumentTitle('Applications');
  const jobs = useStored(['jobs'], listJobs);
  const resumes = useStored(['resumes'], listResumes);
  const letters = useStored(['letters'], listLetters);
  const preferences = useStored(['settings'], loadPreferences);
  // Resumes and letters can be large and are only needed inside an expanded
  // card (or when a stage move picks a default to send), so they load in the
  // background instead of holding the whole tracker behind a spinner. Moves
  // and sent-version snapshots fall back to reading from storage directly.
  const library = useMemo<Library>(
    () => ({ resumes: resumes.data ?? [], letters: letters.data ?? [] }),
    [resumes.data, letters.data],
  );
  if (jobs.loading || preferences.loading) return <Spinner />;
  return (
    <Tracker
      jobs={jobs.data ?? []}
      library={library}
      contacts={preferences.data?.contacts ?? []}
      onContactsChange={async (next) => {
        try {
          const current = await loadPreferences();
          await savePreferences({ ...current, contacts: next });
        } catch (error) {
          toast.error(errorMessage(error));
        }
      }}
    />
  );
}
