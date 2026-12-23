import type { NyscStatus, Profile } from './schema';

export const NYSC_LABELS: Record<NyscStatus, string> = {
  completed: 'Completed (discharge certificate)',
  exempted: 'Exempted (exemption certificate)',
  excluded: 'Excluded (exclusion letter)',
  serving: 'Currently serving',
  awaiting: 'Waiting to be mobilised',
};

const LINES: Record<NyscStatus, string> = {
  completed: 'NYSC: Completed',
  exempted: 'NYSC: Exemption certificate',
  excluded: 'NYSC: Exclusion letter',
  serving: 'NYSC: Currently serving',
  awaiting: 'NYSC: Awaiting mobilisation',
};

/** What the resume says about national service, or '' to say nothing. */
export function nyscLine(profile: Pick<Profile, 'nysc' | 'nyscYear'>): string {
  if (!profile.nysc) return '';
  const year = nyscMet(profile.nysc) ? profile.nyscYear.trim() : '';
  return year ? `${LINES[profile.nysc]} (${year})` : LINES[profile.nysc];
}

/** An advert's "NYSC completed or exempted" is met. */
export const nyscMet = (status: NyscStatus) => status === 'completed' || status === 'exempted' || status === 'excluded';
