/**
 * Questions a person has already been shown in Test Sprint, remembered on
 * this device per identity (account email when signed in, otherwise this
 * browser). Papers are built excluding these fingerprints — and the list is
 * also sent to the AI ("avoid these") so generated papers stay fresh too.
 * Only question text is stored, never anything personal.
 */

export interface SeenEntry {
  fp: string;
  text: string;
}

const KEY_PREFIX = 'smartresume:test-sprint-seen:';
const MAX_ENTRIES = 800;

export const seenIdentityFor = (email: string | null): string => email ?? 'device';

export function loadSeen(identity: string): SeenEntry[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(`${KEY_PREFIX}${identity}`) ?? '[]') as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (entry): entry is SeenEntry =>
        !!entry && typeof entry === 'object' && typeof (entry as SeenEntry).fp === 'string' && typeof (entry as SeenEntry).text === 'string',
    );
  } catch {
    return [];
  }
}

export function appendSeen(identity: string, entries: SeenEntry[]): SeenEntry[] {
  const known = new Set(loadSeen(identity).map((e) => e.fp));
  const next = [...loadSeen(identity)];
  for (const entry of entries) {
    if (!entry.fp || known.has(entry.fp)) continue;
    known.add(entry.fp);
    next.push(entry);
  }
  const trimmed = next.slice(-MAX_ENTRIES);
  try {
    localStorage.setItem(`${KEY_PREFIX}${identity}`, JSON.stringify(trimmed));
  } catch {
    // Private mode: papers still avoid repeats within this visit via the returned list.
  }
  return trimmed;
}
