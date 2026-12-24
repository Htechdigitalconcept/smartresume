/**
 * LinkedIn data-export import. LinkedIn lets members download a copy of their
 * data as a ZIP of CSVs (Profile, Position, Education, Skills, Certifications,
 * Languages, Email Addresses, Phone Numbers). Everything is read on the
 * device and mapped into the same review-and-confirm flow as a CV file import.
 */
import { bullet, createItem, createResume, createSection } from '@/lib/model/factory';
import type { Resume, Section } from '@/lib/model/schema';
import type { ParseReport } from './parse';

export type LinkedInFiles = Map<string, string>;

/** Minimal RFC-4180 CSV parser: quoted fields, escaped quotes, CRLF, embedded newlines. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  const source = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < source.length; i++) {
    const ch = source[i]!;
    if (inQuotes) {
      if (ch === '"') {
        if (source[i + 1] === '"') {
          field += '"';
          i++;
        } else inQuotes = false;
      } else field += ch;
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && source[i + 1] === '\n') i++;
      row.push(field);
      field = '';
      if (row.some((c) => c.trim() !== '')) rows.push(row);
      row = [];
    } else field += ch;
  }
  if (field !== '' || row.length) {
    row.push(field);
    if (row.some((c) => c.trim() !== '')) rows.push(row);
  }
  return rows;
}

type CsvRecord = Record<string, string>;

const normalizeKey = (key: string) => key.replace(/^\uFEFF/, '').trim().toLowerCase();

export function csvRecords(text: string): CsvRecord[] {
  const rows = parseCsv(text);
  if (rows.length < 2) return [];
  const header = rows[0]!.map(normalizeKey);
  return rows.slice(1).map((r) => Object.fromEntries(header.map((h, i) => [h, (r[i] ?? '').trim()])));
}

const get = (record: CsvRecord, ...aliases: string[]): string => {
  for (const alias of aliases) {
    const value = record[normalizeKey(alias)];
    if (value?.trim()) return value.trim();
  }
  return '';
};

const firstColumn = (record: CsvRecord): string => Object.values(record).find((v) => v.trim())?.trim() ?? '';

const MONTHS: Record<string, string> = {
  jan: '01', feb: '02', mar: '03', apr: '04', may: '05', jun: '06',
  jul: '07', aug: '08', sep: '09', oct: '10', nov: '11', dec: '12',
};

/** LinkedIn writes "Jun 2019"; the editor stores "2019-06". Anything else is kept as written. */
export function monthYear(value: string): string {
  const text = value.trim();
  if (!text) return '';
  const iso = /^(\d{4})-(\d{1,2})/.exec(text);
  if (iso) return `${iso[1]}-${iso[2]!.padStart(2, '0')}`;
  if (/^\d{4}$/.test(text)) return text;
  const named = /^([A-Za-z]{3,9})\.?\s+(\d{4})/.exec(text);
  if (named) {
    const month = MONTHS[named[1]!.slice(0, 3).toLowerCase()];
    if (month) return `${named[2]}-${month}`;
  }
  return text;
}

const baseName = (path: string) => path.split(/[\\/]/).pop()?.toLowerCase() ?? '';

function findCsv(files: LinkedInFiles, ...needles: string[]): CsvRecord[] {
  for (const [path, text] of files) {
    const base = baseName(path);
    if (base.endsWith('.csv') && needles.some((n) => base.includes(n))) return csvRecords(text);
  }
  return [];
}

const toBullets = (description: string) =>
  description
    .split(/\r?\n/)
    .map((l) => l.replace(/^\s*[•●▪■◦‣⁃∙○◆▶➤✓✔»›*-]\s*/, '').trim())
    .filter(Boolean)
    .map((t) => bullet(t));

export interface LinkedInImport {
  report: ParseReport;
  /** Readable stand-in for the original document, shown in the review step. */
  text: string;
}

export function linkedInToResume(files: LinkedInFiles): LinkedInImport {
  const warnings: string[] = [];
  const profileRows = findCsv(files, 'profile');
  const positions = findCsv(files, 'position');
  const education = findCsv(files, 'education');
  const skills = findCsv(files, 'skill');
  const certifications = findCsv(files, 'certification');
  const languages = findCsv(files, 'language');
  const emails = findCsv(files, 'email');
  const phones = findCsv(files, 'phone');

  const profileRow = profileRows[0] ?? {};
  const fullName = `${get(profileRow, 'first name')} ${get(profileRow, 'last name')}`.trim();
  const profile = {
    fullName,
    headline: get(profileRow, 'headline'),
    email: emails.length ? get(emails[0]!, 'email address', 'email') || firstColumn(emails[0]!) : '',
    phone: phones.length ? get(phones[0]!, 'phone number', 'phone') || firstColumn(phones[0]!) : '',
    location: get(profileRow, 'geo location', 'location', 'address'),
    portfolio: get(profileRow, 'websites', 'website'),
  };

  const sections: Section[] = [];
  const detected: string[] = [];
  const add = (section: Section) => {
    sections.push(section);
    detected.push(section.title);
  };

  const summary = get(profileRow, 'summary');
  if (summary) {
    const section = createSection('summary');
    if (section.type === 'summary') section.content = summary;
    add(section);
  }

  const experienceItems = positions
    .map((row) => {
      const item = createItem('experience');
      const end = monthYear(get(row, 'end date', 'end'));
      return {
        ...item,
        title: get(row, 'title', 'job title', 'position'),
        organization: get(row, 'company name', 'company', 'employer'),
        location: get(row, 'location'),
        start: monthYear(get(row, 'start date', 'start')),
        end,
        current: !end,
        bullets: toBullets(get(row, 'description')),
      };
    })
    .filter((i) => i.title || i.organization);
  if (experienceItems.length) {
    const section = createSection('experience');
    if (section.type === 'experience') section.items = experienceItems;
    add(section);
  } else warnings.push('No positions were found in the export.');

  const educationItems = education
    .map((row) => {
      const item = createItem('education');
      const end = monthYear(get(row, 'end date', 'end'));
      return {
        ...item,
        degree: get(row, 'degree name', 'degree'),
        field: get(row, 'field of study', 'field'),
        school: get(row, 'school name', 'school', 'university'),
        start: monthYear(get(row, 'start date', 'start')),
        end,
        current: false,
        bullets: toBullets(get(row, 'description')),
      };
    })
    .filter((i) => i.school || i.degree);
  if (educationItems.length) {
    const section = createSection('education');
    if (section.type === 'education') section.items = educationItems;
    add(section);
  }

  const skillNames = [
    ...new Set(
      skills
        .map((r) => get(r, 'name', 'skill') || firstColumn(r))
        .flatMap((s) => s.split(/[,;|]/))
        .map((s) => s.trim())
        .filter(Boolean),
    ),
  ];
  if (skillNames.length) {
    const section = createSection('skills');
    if (section.type === 'skills') section.items = [{ id: createItem('skills').id, name: '', skills: skillNames }];
    add(section);
  }

  const certItems = certifications
    .map((row) => ({
      ...createItem('certifications'),
      name: get(row, 'name', 'certification name', 'certification'),
      issuer: get(row, 'issuing organization', 'issuer', 'authority', 'issuing organisation'),
      date: monthYear(get(row, 'issue date', 'date issued', 'date')),
      expires: monthYear(get(row, 'expiration date', 'expiry date', 'expires')),
      credentialId: get(row, 'credential id', 'credential'),
      link: get(row, 'credential url', 'url', 'link'),
    }))
    .filter((i) => i.name);
  if (certItems.length) {
    const section = createSection('certifications');
    if (section.type === 'certifications') section.items = certItems;
    add(section);
  }

  const languageItems = languages
    .map((row) => ({
      ...createItem('languages'),
      name: get(row, 'name', 'language'),
      level: get(row, 'proficiency', 'level'),
    }))
    .filter((i) => i.name);
  if (languageItems.length) {
    const section = createSection('languages');
    if (section.type === 'languages') section.items = languageItems;
    add(section);
  }

  if (!fullName) warnings.push('No name was found in Profile.csv — please add it.');
  if (!profile.email) warnings.push('No email address was found in the export. Add one in the editor.');
  if (!profile.phone) warnings.push('No phone number was found in the export. Add one in the editor.');
  if (!positions.length) warnings.push('The export may be missing Position.csv — request the archive with all data, not just profile details.');
  warnings.push('Roles with no end date were marked as current, and dates were converted to month/year — please check them.');

  const resume: Resume = createResume({ name: fullName || 'LinkedIn resume', profile, sections });
  const text = [
    fullName,
    profile.headline,
    [profile.email, profile.phone, profile.location].filter(Boolean).join(' · '),
    summary && `\nSummary\n${summary}`,
    experienceItems.length &&
      `\nExperience\n${experienceItems.map((i) => `${i.title} at ${i.organization} (${i.start}${i.current ? ' – Present' : ` – ${i.end}`})`).join('\n')}`,
    educationItems.length &&
      `\nEducation\n${educationItems.map((i) => `${i.degree} ${i.field} — ${i.school}`).join('\n')}`,
    skillNames.length && `\nSkills\n${skillNames.join(', ')}`,
  ]
    .filter(Boolean)
    .join('\n');

  return { report: { resume, detected, warnings }, text };
}
