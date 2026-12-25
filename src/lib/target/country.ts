/**
 * "Japa mode": market-fit guidance per target country, plus deterministic
 * flags over the resume as saved (personal-detail extras, missing NYSC
 * status, local phone format, wrong paper size). Guidance only — the
 * resume document itself is never rewritten here.
 */
import type { Resume, TargetCountry } from '@/lib/model/schema';

export interface CountryGuidance {
  name: string;
  paperSize: 'a4' | 'letter';
  length: string;
  /** things this market expects you to leave off */
  remove: string[];
  /** things this market expects to see */
  keep: string[];
  note: string;
}

export const COUNTRY_LABELS: Record<TargetCountry, string> = {
  NG: 'Nigeria',
  UK: 'United Kingdom',
  US: 'United States',
  CA: 'Canada',
};

export const COUNTRY_GUIDANCE: Record<TargetCountry, CountryGuidance> = {
  NG: {
    name: 'Nigeria',
    paperSize: 'a4',
    length: '2–3 pages for experienced hires; longer is fine for academia and the public sector.',
    remove: [
      'Date of birth, marital status, state of origin and LGA from the CV body — current private-sector guidance discourages them (application forms may still ask).',
      'A photo, unless the advert asks for one.',
    ],
    keep: [
      'Your NYSC status (serving, completed/discharged, exempted) — recruiters look for it, and omitting it gets graduates culled.',
      'Phone in local format (0…) is fine for Nigerian employers.',
    ],
    note: 'A4 paper · British spelling.',
  },
  UK: {
    name: 'United Kingdom',
    paperSize: 'a4',
    length: 'Around 2 pages; concise and evidence-led.',
    remove: ['Photo, date of birth/age, marital status and nationality — UK recruiters do not expect them, and they can bias shortlisting.'],
    keep: [
      'One short work-authorisation line if you need a visa (“Eligible to work in the UK” or your visa status).',
      'British spelling (organised; programme for a course of study).',
    ],
    note: 'A4 paper · dates as “Jan 2024”.',
  },
  US: {
    name: 'United States',
    paperSize: 'letter',
    length: '1 page early-career; 2 pages earns its place for senior roles.',
    remove: ['Photo, date of birth/age, marital status and nationality — US screening must not see protected characteristics.'],
    keep: [
      'A work-authorisation line only if relevant; otherwise leave nationality out entirely.',
      'US spelling and MM/YYYY dates.',
    ],
    note: 'Letter paper (not A4) · quantify impact aggressively — numbers carry weight.',
  },
  CA: {
    name: 'Canada',
    paperSize: 'letter',
    length: '1–2 pages depending on experience.',
    remove: ['Photo, date of birth/age, marital status and nationality.'],
    keep: [
      'A work-authorisation line if you are not a citizen or permanent resident.',
      'Canadian spelling (organised, centre) — US spellings usually pass too.',
    ],
    note: 'Letter paper · keyword-match the posting; large employers run strict ATS gates.',
  },
};

/** Personal details that belong on forms, not CVs — matched against profile extras labels. */
const PERSONAL_DETAIL = /\b(date of birth|d\.?o\.?b\.?|age|marital|gender|sex|photo|state of origin|l\.?g\.?a\.?|local government|religion|nationality)\b/i;

const NYSC_MENTION = /nysc|corps member|discharge certificate|exemption certificate/i;

export type CountryFlagLevel = 'remove' | 'add' | 'fix';

export interface CountryFlag {
  level: CountryFlagLevel;
  message: string;
}

/** Flags for one resume aimed at its target country, most important first. */
export function countryFlags(resume: Resume): CountryFlag[] {
  const country = resume.target.country;
  const guidance = COUNTRY_GUIDANCE[country];
  const flags: CountryFlag[] = [];

  for (const extra of resume.profile.extras) {
    if (!PERSONAL_DETAIL.test(extra.label)) continue;
    flags.push({
      level: 'remove',
      message:
        country === 'NG'
          ? `Drop “${extra.label}” from the CV — Nigerian private-sector guidance discourages personal details like this on the CV itself (forms may still ask).`
          : `Remove “${extra.label}” — ${guidance.name} recruiters do not expect personal details like this, and screening software may penalise them.`,
    });
  }

  if (country === 'NG' && !resume.profile.nysc && !NYSC_MENTION.test(JSON.stringify(resume.sections))) {
    flags.push({
      level: 'add',
      message:
        'Add your NYSC status (serving, completed/discharged, exempted or awaiting) — set it in your profile. Nigerian recruiters look for it, and graduates get culled for omitting it.',
    });
  }

  const phone = resume.profile.phone.trim();
  if (phone && country !== 'NG' && /^0[\d\s]/.test(phone)) {
    flags.push({
      level: 'fix',
      message: `Phone is in local format (“${phone}”). For ${guidance.name}, write it internationally (e.g. +234 80…) — 0-trunk numbers often fail foreign parsers.`,
    });
  }

  if (resume.design.paperSize !== guidance.paperSize) {
    flags.push({
      level: 'fix',
      message: `Paper is set to ${resume.design.paperSize === 'a4' ? 'A4' : 'Letter'}; ${guidance.name} employers expect ${guidance.paperSize === 'a4' ? 'A4' : 'Letter'} — change it in the Design panel.`,
    });
  }

  return flags;
}
