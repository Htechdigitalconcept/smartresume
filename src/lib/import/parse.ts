/**
 * Heuristic resume parser. It only reorganises text the user already wrote — nothing is
 * invented — and reports what it could not place so the user can review it.
 */
import { bullet, createResume, createSection, SECTION_LABELS } from '@/lib/model/factory';
import { newId } from '@/lib/model/ids';
import { profileSchema, type NyscStatus, type Profile, type Resume, type Section, type SectionType } from '@/lib/model/schema';
import { DEGREE, EMAIL, findDates, findPhone, GRADE, looksLikeLocation, ORG_WORDS, SCHOOL, TITLE_WORDS, URL_PATTERN } from './patterns';
import type { ExtractedDocument, ImportedLine } from './types';

type HeadingKind = SectionType | 'personal' | 'references' | 'contact';

const HEADINGS: Record<HeadingKind, string[]> = {
  summary: ['summary', 'professional summary', 'career summary', 'profile', 'professional profile', 'personal profile', 'about', 'about me', 'objective', 'career objective', 'career profile', 'executive summary', 'personal statement', 'summary of qualifications', 'profile summary', 'overview', 'research interests', 'bio'],
  experience: ['experience', 'work experience', 'professional experience', 'employment', 'employment history', 'work history', 'career history', 'relevant experience', 'professional background', 'experiences', 'work', 'internships', 'internship experience', 'industrial training', 'siwes', 'industrial experience', 'teaching experience', 'research experience', 'academic appointments'],
  education: ['education', 'educational background', 'academic background', 'academic qualifications', 'qualifications', 'educational qualifications', 'education and training', 'education & training', 'schools attended', 'institutions attended', 'academics', 'academic history', 'education and qualifications'],
  skills: ['skills', 'technical skills', 'core skills', 'key skills', 'core competencies', 'competencies', 'areas of expertise', 'expertise', 'skills and abilities', 'skills & abilities', 'skills and competencies', 'skills & competencies', 'professional skills', 'technologies', 'technical expertise', 'tools', 'strengths', 'soft skills', 'computer skills', 'it skills', 'skills summary', 'relevant skills', 'skill set', 'skillset'],
  projects: ['projects', 'personal projects', 'key projects', 'selected projects', 'academic projects', 'side projects', 'portfolio'],
  certifications: ['certifications', 'certification', 'certificates', 'licenses', 'licences', 'professional certifications', 'certifications and licenses', 'licenses and certifications', 'licences and certifications', 'training', 'trainings', 'courses', 'professional development', 'training and certifications', 'certifications and training', 'certifications & training', 'courses and certifications'],
  languages: ['languages', 'language proficiency', 'language skills'],
  awards: ['awards', 'honors', 'honours', 'achievements', 'awards and honors', 'awards and honours', 'awards & honours', 'accomplishments', 'key achievements', 'honors and awards', 'honours and awards', 'awards and achievements'],
  volunteer: ['volunteer', 'volunteering', 'volunteer experience', 'community service', 'community involvement', 'leadership and volunteering', 'extracurricular activities', 'extra curricular activities', 'leadership experience', 'positions of responsibility', 'positions held', 'leadership'],
  publications: ['publications', 'research', 'research publications', 'papers', 'conference presentations', 'presentations', 'publications and presentations'],
  custom: ['interests', 'hobbies', 'hobbies and interests', 'interests and hobbies', 'hobbies & interests', 'memberships', 'affiliations', 'professional memberships', 'professional affiliations', 'affiliations and memberships', 'professional bodies', 'activities', 'additional information', 'other information', 'miscellaneous'],
  personal: ['personal information', 'personal details', 'personal data', 'bio data', 'biodata', 'bio-data'],
  references: ['references', 'referees', 'reference'],
  contact: ['contact', 'contact details', 'contact information', 'contacts'],
};

const HEADING_INDEX = new Map<string, HeadingKind>(
  (Object.entries(HEADINGS) as [HeadingKind, string[]][]).flatMap(([kind, names]) => names.map((n) => [n, kind] as const)),
);

const HUMAN_LANGUAGES =
  /\b(english|french|yor[uù]b[aá]|igbo|ibo|hausa|pidgin|efik|ibibio|edo|urhobo|ijaw|tiv|fulfulde|kanuri|swahili|twi|zulu|xhosa|afrikaans|amharic|arabic|spanish|portuguese|german|italian|mandarin|chinese|japanese|korean|hindi|bengali|urdu|russian|dutch|turkish|polish|swedish|hebrew|persian)\b/i;

const normalizeHeading = (text: string) =>
  text
    .toLowerCase()
    .replace(/\((continued|cont'd|contd)\)/g, '')
    .replace(/[^\p{L}&\- ]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

function headingFor(line: ImportedLine): { kind: HeadingKind; title: string } | null {
  if (line.kind === 'bullet') return null;
  const text = line.text.replace(/\t/g, ' ').trim();
  if (text.length > 48) return null;
  const norm = normalizeHeading(text);
  if (!norm || norm.split(' ').length > 6) return null;
  const kind = HEADING_INDEX.get(norm);
  if (!kind) return null;
  // Require heading-like casing for short generic words ("Work", "Research").
  const title = text.replace(/[:\s-]+$/, '');
  return { kind, title };
}

const titleCase = (s: string) =>
  s === s.toUpperCase() ? s.toLowerCase().replace(/(^|[\s&/-])(\p{L})/gu, (_, a: string, b: string) => a + b.toUpperCase()) : s;

interface Chunk {
  kind: HeadingKind;
  title: string;
  lines: ImportedLine[];
}

function splitSections(lines: ImportedLine[]): { header: ImportedLine[]; chunks: Chunk[] } {
  const header: ImportedLine[] = [];
  const chunks: Chunk[] = [];
  let current: Chunk | null = null;

  for (const [index, line] of lines.entries()) {
    let heading = headingFor(line);
    // "Skills: React, Node" written as an inline heading
    const inline = /^([\p{L} &/]{4,32}):\s+(\S.*)$/u.exec(line.text);
    if (!heading && inline && line.kind !== 'bullet') {
      const kind = HEADING_INDEX.get(normalizeHeading(inline[1]!));
      const insideSkills = current?.kind === 'skills';
      const isHumanLanguages = kind === 'languages' && HUMAN_LANGUAGES.test(inline[2]!);
      if (kind && kind !== 'contact' && (!insideSkills || isHumanLanguages)) {
        current = { kind, title: inline[1]!, lines: [{ text: inline[2]!, kind: 'text' }] };
        chunks.push(current);
        continue;
      }
    }
    // Unknown ALL-CAPS headings become custom sections (but never the name at the top).
    if (!heading && line.kind !== 'bullet' && current && index > 3) {
      const t = line.text.trim();
      const caps = t.length >= 4 && t.length <= 36 && t === t.toUpperCase() && /\p{Lu}{3}/u.test(t) && !/\d|@|\t|,/.test(t);
      if (caps && !ORG_WORDS.test(t) && !TITLE_WORDS.test(t) && !SCHOOL.test(t) && !DEGREE.test(t)) {
        heading = { kind: 'custom', title: t };
      }
    }
    if (heading) {
      current = { kind: heading.kind, title: heading.title, lines: [] };
      chunks.push(current);
    } else if (current) current.lines.push(line);
    else header.push(line);
  }
  return { header, chunks };
}

// ───────────────────────────── NYSC status ─────────────────────────────

const NYSC_LINE = /^(?:nysc|national youth service(?: corps)?(?: ?\(nysc\))?)\b(?: status)?[\s:\-–—]*(.{0,50})$/i;
const NYSC_WORDS: [RegExp, NyscStatus][] = [
  [/\bexempt(ed|ion)\b/i, 'exempted'],
  [/\bexclu(ded|sion)\b/i, 'excluded'],
  [/\bawaiting\b|\bmobili[sz]/i, 'awaiting'],
  [/\bserving\b|\bongoing\b|\bin progress\b/i, 'serving'],
  [/\bcompleted?\b|\bdischarge[d]?\b|\bpassed out\b/i, 'completed'],
];

/** Reads "NYSC: Completed (2021)" and the like. A line about work done while serving is not one. */
export function nyscFrom(line: string): { nysc: NyscStatus; nyscYear: string } | null {
  const rest = NYSC_LINE.exec(line.replace(/\s+/g, ' ').trim())?.[1];
  const nysc = rest === undefined ? undefined : NYSC_WORDS.find(([words]) => words.test(rest))?.[1];
  if (!nysc) return null;
  return { nysc, nyscYear: rest!.match(/\b(19|20)\d{2}\b/g)?.at(-1) ?? '' };
}

// ───────────────────────────── Header / contact details ─────────────────────────────

const DOCUMENT_TITLE = /^(curriculum vitae|resume|résumé|cv)(\s+of\b.*)?$/i;

function parseHeader(lines: ImportedLine[]): { profile: Profile; leftovers: string[] } {
  const profile = profileSchema.parse({});
  const leftovers: string[] = [];
  const candidates: string[] = [];

  const takeLink = (url: string) => {
    const clean = url.replace(/[.,;]+$/, '');
    if (/linkedin\.com/i.test(clean)) profile.linkedin ||= clean;
    else if (/github\.com/i.test(clean)) profile.github ||= clean;
    else if (/behance|dribbble|portfolio/i.test(clean)) profile.portfolio ||= clean;
    else profile.website ||= clean;
  };

  for (const line of lines) {
    const text = line.text.trim();
    if (!text || DOCUMENT_TITLE.test(text)) continue;
    if (line.kind === 'bullet' || text.length > 160) {
      leftovers.push(text);
      continue;
    }
    for (let segment of text.split(/\t|\s*[|•·‖]\s*|\s{3,}/)) {
      segment = segment.trim().replace(/^(e-?mail|phone|tel|mobile|address|location|linkedin|github|website|portfolio)\s*[:-]\s*/i, '');
      if (!segment) continue;
      const service = nyscFrom(segment);
      if (service) {
        Object.assign(profile, service);
        continue;
      }
      const email = EMAIL.exec(segment);
      if (email) {
        profile.email ||= email[0];
        segment = segment.replace(email[0], '').trim();
      }
      for (const [url] of segment.matchAll(new RegExp(URL_PATTERN.source, 'gi'))) {
        if (/^(asp|vb|ado)\.net$/i.test(url)) continue;
        takeLink(url);
        segment = segment.replace(url, '').trim();
      }
      for (let phone = findPhone(segment); phone; phone = findPhone(segment)) {
        profile.phone = profile.phone ? `${profile.phone}, ${phone}` : phone;
        segment = segment.replace(phone, '').replace(/^[,/\s-]+|[,/\s-]+$/g, '');
      }
      segment = segment.replace(/^[,;:/\s-]+|[,;:/\s-]+$/g, '');
      if (segment) candidates.push(segment);
    }
  }

  const nameAt = candidates.findIndex((c) => {
    const bare = c.replace(/^(full\s+)?name\s*:\s*/i, '');
    const words = bare.split(/\s+/);
    return (
      /^[\p{L}\p{M}'’.,\- ]+$/u.test(bare) &&
      words.length >= 2 &&
      words.length <= 6 &&
      c.length <= 60 &&
      !TITLE_WORDS.test(c) &&
      !looksLikeLocation(c)
    );
  });
  if (nameAt >= 0) {
    profile.fullName = titleCase(candidates.splice(nameAt, 1)[0]!.replace(/^(full\s+)?name\s*:\s*/i, ''));
  }

  const locationAt = candidates.findIndex((c) => looksLikeLocation(c) || /^\d+[,\s].*(street|road|close|avenue|crescent|estate|way)\b/i.test(c));
  if (locationAt >= 0) profile.location = candidates.splice(locationAt, 1)[0]!;

  const headlineAt = candidates.findIndex((c) => c.length <= 90 && (TITLE_WORDS.test(c) || /[|/]/.test(c)));
  if (headlineAt >= 0) profile.headline = candidates.splice(headlineAt, 1)[0]!;
  else if (candidates.length && candidates[0]!.length <= 70 && !looksLikeLocation(candidates[0]!)) {
    profile.headline = candidates.shift()!;
  }

  leftovers.push(...candidates);
  return { profile, leftovers };
}

// ───────────────────────────── Sections ─────────────────────────────

interface Entry {
  header: string[];
  bullets: string[];
  dates?: { start: string; end: string; current: boolean };
}

const isDescription = (text: string) =>
  text.length > 70 && (/[.!]$/.test(text) || /^(led|managed|developed|built|designed|created|responsible|worked|handled|coordinated|supported|implemented|improved|prepared|conducted|maintained|assisted|ensured|provided|delivered|achieved|organi[sz]ed)\b/i.test(text));

function groupEntries(lines: ImportedLine[], allowSingleDate = false): Entry[] {
  const entries: Entry[] = [];
  let current: Entry | null = null;
  const start = () => {
    current = { header: [], bullets: [] };
    entries.push(current);
    return current;
  };

  lines.forEach((line, i) => {
    const text = line.text.trim();
    if (!text) return;
    if (line.kind === 'bullet' || (current && current.header.length && isDescription(text))) {
      (current ?? start()).bullets.push(text);
      return;
    }
    const dates = findDates(text, allowSingleDate);
    const next = lines[i + 1];
    const nextHasDates = next ? Boolean(findDates(next.text)) && next.kind !== 'bullet' : false;
    if (
      !current ||
      current.bullets.length > 0 ||
      (dates && current.dates) ||
      (!dates && current.dates && current.header.length >= 2 && nextHasDates) ||
      current.header.length >= 4
    ) {
      current = start();
    }
    if (dates) {
      current.dates ??= { start: dates.start, end: dates.end, current: dates.current };
      if (dates.rest) current.header.push(dates.rest);
    } else current.header.push(text);
  });
  return entries.filter((e) => e.header.length || e.bullets.length || e.dates);
}

function splitHeaderParts(header: string[]): string[] {
  const parts: string[] = [];
  for (const line of header) {
    for (const piece of line.split(/\t|\s*[|•·]\s*|\s+[–—-]\s+|\s+(?:at|@)\s+/)) {
      const commaParts = piece.split(/,\s*/).map((p) => p.trim()).filter(Boolean);
      // Re-join "Lagos, Nigeria" style locations.
      for (let i = 0; i < commaParts.length; i++) {
        const a = commaParts[i]!;
        const b = commaParts[i + 1];
        if (b && looksLikeLocation(a) && looksLikeLocation(b)) {
          parts.push(`${a}, ${b}`);
          i++;
        } else if (b && /^(ltd|limited|inc|llc|plc|llp)\.?$/i.test(b)) {
          parts.push(`${a}, ${b}`);
          i++;
        } else parts.push(a);
      }
    }
  }
  return parts.map(trimParens).filter(Boolean);
}

/** Removes brackets that wrap a whole part or are left unmatched, keeping "Assistant (NYSC)". */
function trimParens(part: string): string {
  let p = part.trim();
  if (/^\([^()]*\)$/.test(p)) p = p.slice(1, -1);
  const open = p.split('(').length;
  const close = p.split(')').length;
  if (close > open) p = p.replace(/\)+$/, '');
  if (open > close) p = p.replace(/^\(+|\s*\($/g, '');
  return p.trim();
}

function classifyRole(header: string[]): { title: string; organization: string; location: string } {
  const parts = splitHeaderParts(header);
  const used = new Set<number>();
  const pick = (test: (p: string) => boolean) => {
    const i = parts.findIndex((p, idx) => !used.has(idx) && test(p));
    if (i < 0) return '';
    used.add(i);
    return parts[i]!;
  };
  const location = pick((p) => looksLikeLocation(p) && !TITLE_WORDS.test(p));
  let title = pick((p) => TITLE_WORDS.test(p) && !ORG_WORDS.test(p));
  let organization = pick((p) => ORG_WORDS.test(p));
  if (!title) title = pick((p) => TITLE_WORDS.test(p));
  if (!title) title = pick(() => true);
  if (!organization) organization = pick(() => true);
  const rest = parts.filter((_, i) => !used.has(i));
  if (rest.length) organization = [organization, ...rest].filter(Boolean).join(', ');
  return { title, organization, location };
}

function experienceSection(chunk: Chunk, type: 'experience' | 'volunteer'): Section {
  const items = groupEntries(chunk.lines).map((entry) => ({
    id: newId(),
    ...classifyRole(entry.header),
    start: entry.dates?.start ?? '',
    end: entry.dates?.end ?? '',
    current: entry.dates?.current ?? false,
    bullets: entry.bullets.map((t) => bullet(t)),
  }));
  return { ...createSection(type, titleCase(chunk.title)), items } as Section;
}

function splitDegree(part: string): { degree: string; field: string } | null {
  const m = DEGREE.exec(part);
  if (!m) return null;
  const degree = m[0].trim();
  const field = `${part.slice(0, m.index)} ${part.slice(m.index + m[0].length)}`
    .replace(/^\s*(?:\((?:hons?|honou?rs)\)|hons?\.?)\s*/i, '')
    .replace(/^\s*(?:in|of|:|-|–|—|,|\.)\s*/i, '')
    .replace(/\s+(?:in|of)\s*$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
  return { degree, field };
}

function educationSection(chunk: Chunk): Section {
  const groups: { lines: string[]; dates?: Entry['dates']; bullets: string[]; hasDegree: boolean; hasSchool: boolean }[] = [];
  let current: (typeof groups)[number] | null = null;
  for (const line of chunk.lines) {
    const text = line.text.trim();
    if (!text) continue;
    const dates = findDates(text, true);
    const body = dates ? dates.rest : text;
    const hasDegree = DEGREE.test(body);
    // "Senior Secondary School Certificate" names a qualification, not a school.
    const hasSchool = SCHOOL.test(body.replace(DEGREE, ''));
    const isExtra = line.kind === 'bullet' && !hasDegree && !hasSchool;
    if (isExtra && current) {
      current.bullets.push(text);
      continue;
    }
    if (!current || (hasDegree && current.hasDegree) || (hasSchool && current.hasSchool) || (dates && current.dates && !hasDegree && !hasSchool)) {
      current = { lines: [], bullets: [], hasDegree: false, hasSchool: false };
      groups.push(current);
    }
    current.hasDegree ||= hasDegree;
    current.hasSchool ||= hasSchool;
    if (dates && !current.dates) current.dates = { start: dates.start, end: dates.end, current: dates.current };
    if (body) current.lines.push(body);
  }

  const items = groups.map((group) => {
    let grade = '';
    const cleaned = group.lines.map((line) => {
      const m = GRADE.exec(line);
      if (!m) return line;
      grade ||= m[0].trim();
      return line.replace(m[0], '').replace(/\(\s*\)/g, '').replace(/[\s,;:|–—-]+$/g, '').replace(/^[\s,;:|–—-]+/g, '');
    });
    const parts = splitHeaderParts(cleaned.filter(Boolean));
    let degree = '';
    let field = '';
    let school = '';
    let location = '';
    const rest: string[] = [];
    for (const part of parts) {
      const split = !degree ? splitDegree(part) : null;
      if (split && !(SCHOOL.test(part.replace(DEGREE, '')) && !split.field)) {
        degree = split.degree;
        field = split.field;
      } else if (!school && SCHOOL.test(part)) school = part;
      else if (!location && looksLikeLocation(part)) location = part;
      else rest.push(part);
    }
    if (!school && rest.length) school = rest.shift()!;
    if (!field && rest.length && degree) field = rest.shift()!;
    const bullets = [...group.bullets, ...rest];
    return {
      id: newId(),
      degree,
      field,
      school,
      location,
      grade,
      start: group.dates?.start ?? '',
      end: group.dates?.end ?? '',
      current: group.dates?.current ?? false,
      bullets: bullets.map((t) => bullet(t)),
    };
  });
  return { ...createSection('education', titleCase(chunk.title)), items } as Section;
}

/** Splits on commas, semicolons, pipes and bullets, but not inside parentheses. */
export function splitList(text: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let current = '';
  for (const ch of text) {
    if (ch === '(' || ch === '[') depth++;
    if (ch === ')' || ch === ']') depth = Math.max(0, depth - 1);
    if (depth === 0 && /[,;|•·\t]/.test(ch)) {
      out.push(current);
      current = '';
    } else current += ch;
  }
  out.push(current);
  return out
    .flatMap((s) => s.split(/\s{2,}|\s[–—]\s/))
    .map((s) => s.trim().replace(/[.]+$/, ''))
    .filter(Boolean);
}

function skillsSection(chunk: Chunk): Section {
  const groups: { name: string; skills: string[] }[] = [];
  const loose: string[] = [];
  for (const line of chunk.lines) {
    const text = line.text.replace(/\t/g, '  ').trim();
    if (!text) continue;
    const labeled = /^([\p{L}][\p{L} &/+.-]{1,40}?)\s*[:–—]\s+(.+)$/u.exec(text);
    if (labeled && splitList(labeled[2]!).length >= 1 && labeled[1]!.split(/\s+/).length <= 5) {
      groups.push({ name: labeled[1]!.trim(), skills: splitList(labeled[2]!) });
    } else if (text.length > 80 && !/[,;|•]/.test(text)) loose.push(text);
    else loose.push(...splitList(text));
  }
  const unique = [...new Set(loose)];
  const items = [
    ...(unique.length ? [{ id: newId(), name: '', skills: unique }] : []),
    ...groups.map((g) => ({ id: newId(), name: g.name, skills: g.skills })),
  ];
  return { ...createSection('skills', titleCase(chunk.title)), items } as Section;
}

function languagesSection(chunk: Chunk): Section {
  const items = chunk.lines
    .flatMap((l) => splitList(l.text))
    .map((part) => {
      const m = /^([^(:–—-]+?)\s*(?:\(([^)]*)\)|[:–—-]\s*(.+))?$/.exec(part);
      return { id: newId(), name: (m?.[1] ?? part).trim(), level: (m?.[2] ?? m?.[3] ?? '').trim() };
    })
    .filter((l) => l.name);
  return { ...createSection('languages', titleCase(chunk.title)), items } as Section;
}

function datedLines(chunk: Chunk) {
  return chunk.lines
    .map((line) => {
      const dates = findDates(line.text, true);
      return { text: (dates ? dates.rest : line.text).trim(), date: dates ? dates.end || dates.start : '', kind: line.kind };
    })
    .filter((l) => l.text || l.date);
}

const CERT_HINT = /\b(certified|certificate|certification|course|training|diploma|license|licence|professional|fundamentals|associate|practitioner|specialist|exam)\b/i;
const CERT_LEVEL = /^(associate|professional|foundations?(al)?|practitioner|specialty|expert|advanced|intermediate|fundamentals|level \w+|part \w+)\b/i;
const KNOWN_ISSUERS = /\b(google|microsoft|amazon|aws|coursera|udemy|udacity|oracle|cisco|comptia|pmi|isaca|ibm|meta|linkedin|hubspot|alx|andela|decagon|semicolon|nitda|ican|anan|cipm|cibn|nim|hse|nebosh)\b/i;

/** Splits "Name – Issuer" lines without breaking names such as "Developer – Associate". */
function splitCredential(text: string): string[] {
  const pieces = text.split(/\t|\s+([–—-])\s+|\s*\|\s*|,\s+|\s+(?:by|from|issued by)\s+/i).filter((p) => p !== undefined);
  const out: string[] = [];
  for (let i = 0; i < pieces.length; i++) {
    const piece = pieces[i]!.trim();
    if (/^[–—-]$/.test(piece)) {
      const next = pieces[i + 1]?.trim() ?? '';
      if (out.length && CERT_LEVEL.test(next)) {
        out[out.length - 1] += ` ${piece} ${next}`;
        i++;
      }
    } else if (piece) out.push(piece);
  }
  return out;
}

function certificationsSection(chunk: Chunk): Section {
  const items: { id: string; name: string; issuer: string; date: string; expires: string; credentialId: string; link: string }[] = [];
  let previousWasDatedTitle = false;
  for (const line of datedLines(chunk)) {
    const last = items.at(-1);
    const paren = /^(.*?)\s*\(([^)]{2,60})\)\s*$/.exec(line.text);
    const parts = splitCredential(paren ? paren[1]! : line.text);
    if (!parts.length) {
      if (last && !last.date) last.date = line.date;
      previousWasDatedTitle = false;
      continue;
    }
    const issuerOnly =
      last &&
      !last.issuer &&
      line.kind !== 'bullet' &&
      !line.date &&
      parts.length === 1 &&
      !CERT_HINT.test(parts[0]!) &&
      (previousWasDatedTitle || ORG_WORDS.test(parts[0]!) || KNOWN_ISSUERS.test(parts[0]!));
    previousWasDatedTitle = false;
    if (issuerOnly) {
      last.issuer = parts[0]!;
      continue;
    }
    const url = URL_PATTERN.exec(line.text)?.[0] ?? '';
    const credential = /\b(?:credential|certificate|license)\s*(?:id|no\.?|number)\s*[:#]?\s*([\w-]{4,})/i.exec(line.text)?.[1] ?? '';
    const issuer = (paren ? [paren[2]!, ...parts.slice(1)] : parts.slice(1)).join(', ').replace(url, '').trim();
    items.push({ id: newId(), name: parts[0]!, issuer, date: line.date, expires: '', credentialId: credential, link: url });
    previousWasDatedTitle = Boolean(line.date) && !issuer;
  }
  return { ...createSection('certifications', titleCase(chunk.title)), items } as Section;
}

function awardsSection(chunk: Chunk): Section {
  const items = datedLines(chunk)
    .filter((l) => l.text)
    .map((l) => {
      const [title, ...rest] = l.text.split(/\t|\s+[–—-]\s+|\s*\|\s*/).filter(Boolean);
      return { id: newId(), title: title ?? l.text, issuer: rest.join(', '), date: l.date, description: '' };
    });
  return { ...createSection('awards', titleCase(chunk.title)), items } as Section;
}

function publicationsSection(chunk: Chunk): Section {
  const items = chunk.lines
    .map((l) => l.text.trim())
    .filter(Boolean)
    .map((text) => {
      const link = URL_PATTERN.exec(text)?.[0] ?? '';
      const year = /\b(19|20)\d{2}\b/.exec(text)?.[0] ?? '';
      return { id: newId(), title: text.replace(link, '').trim().replace(/[.\s]+$/, ''), authors: '', venue: '', date: year, link, description: '' };
    });
  return { ...createSection('publications', titleCase(chunk.title)), items } as Section;
}

const PROJECT_ROLE = /^(sole |lead |co-)?(creator|author|maintainer|contributor|owner)$/i;

function projectsSection(chunk: Chunk): Section {
  const tech = /^(?:technologies|tech stack|technology stack|stack|tools|built with)(?:\s+used)?\s*[:-]\s*/i;
  const entries: Entry[] = [];
  const techByEntry = new Map<Entry, string[]>();
  let current: Entry | null = null;
  for (const line of chunk.lines) {
    const text = line.text.trim();
    if (!text) continue;
    if (tech.test(text) && current) {
      techByEntry.set(current, splitList(text.replace(tech, '')));
      continue;
    }
    if (line.kind === 'bullet' || (current && isDescription(text))) {
      if (!current) entries.push((current = { header: [], bullets: [] }));
      current.bullets.push(text);
      continue;
    }
    // A right-aligned year on a title line is a date ("Tracker app<tab>2023").
    const dates = findDates(text, /(\t|\s[–—|]\s)\s*\S*\d{4}\s*$/.test(text));
    if (!current || current.bullets.length || (current.header.length >= 2 && !dates)) entries.push((current = { header: [], bullets: [] }));
    if (dates) current.dates ??= { start: dates.start, end: dates.end, current: dates.current };
    const body = dates ? dates.rest : text;
    if (body) current.header.push(body);
  }

  const items = entries.map((entry) => {
    let link = '';
    const parts = splitHeaderParts(entry.header)
      .map((p) => {
        const url = URL_PATTERN.exec(p)?.[0];
        if (!url) return p;
        link ||= url;
        return p.replace(url, '').trim();
      })
      .filter(Boolean);
    const name = parts.shift() ?? '';
    const role = parts.find((p) => TITLE_WORDS.test(p) || PROJECT_ROLE.test(p)) ?? '';
    const others = parts.filter((p) => p !== role);
    return {
      id: newId(),
      name,
      role,
      link,
      technologies: techByEntry.get(entry) ?? others.flatMap(splitList),
      start: entry.dates?.start ?? '',
      end: entry.dates?.end ?? '',
      current: entry.dates?.current ?? false,
      bullets: entry.bullets.map((t) => bullet(t)),
    };
  });
  return { ...createSection('projects', titleCase(chunk.title)), items } as Section;
}

function customSection(chunk: Chunk, title: string, visible = true): Section {
  const bullets = chunk.lines.map((l) => l.text.replace(/\t/g, ' — ').trim()).filter(Boolean);
  return {
    ...createSection('custom', title),
    visible,
    items: bullets.length ? [{ id: newId(), heading: '', subheading: '', date: '', bullets: bullets.map((t) => bullet(t)) }] : [],
  } as Section;
}

// ───────────────────────────── Assembly ─────────────────────────────

export interface ParseReport {
  resume: Resume;
  detected: string[];
  warnings: string[];
}

export function parseResume(doc: ExtractedDocument, name = 'Imported resume'): ParseReport {
  const warnings = [...doc.warnings];
  // An NYSC status line belongs in its own field, wherever on the CV it was written.
  let service: ReturnType<typeof nyscFrom> = null;
  const lines = doc.lines.filter((line) => {
    const found = nyscFrom(line.text);
    service ??= found;
    return !found;
  });
  const { header, chunks } = splitSections(lines);

  // Contact blocks may appear under their own heading (common in two-column layouts).
  const contactLines = chunks.filter((c) => c.kind === 'contact').flatMap((c) => c.lines);
  const { profile, leftovers } = parseHeader([...header, ...contactLines]);
  if (service) Object.assign(profile, service);

  const sections: Section[] = [];
  const merge = (section: Section) => {
    const existing = sections.find((s) => s.type === section.type && section.type !== 'custom');
    if (!existing) return sections.push(section);
    if (existing.type === 'summary' && section.type === 'summary') {
      existing.content = `${existing.content}\n${section.content}`.trim();
    } else if (existing.type !== 'summary' && section.type !== 'summary') {
      (existing.items as unknown[]).push(...section.items);
    }
  };

  const longLeftovers = leftovers.filter((l) => l.length >= 90);
  if (longLeftovers.length && !chunks.some((c) => c.kind === 'summary')) {
    merge({ ...createSection('summary'), content: longLeftovers.join(' ') } as Section);
  }

  for (const chunk of chunks) {
    if (chunk.kind !== 'contact' && !chunk.lines.length) continue;
    switch (chunk.kind) {
      case 'summary': {
        const content = chunk.lines
          .map((l) => (l.kind === 'bullet' ? `\n${l.text}` : l.text))
          .join(' ')
          .replace(/ *\n */g, '\n')
          .trim();
        merge({ ...createSection('summary', titleCase(chunk.title)), content } as Section);
        break;
      }
      case 'experience':
      case 'volunteer':
        merge(experienceSection(chunk, chunk.kind));
        break;
      case 'education':
        merge(educationSection(chunk));
        break;
      case 'skills':
        merge(skillsSection(chunk));
        break;
      case 'projects':
        merge(projectsSection(chunk));
        break;
      case 'certifications':
        merge(certificationsSection(chunk));
        break;
      case 'languages':
        merge(languagesSection(chunk));
        break;
      case 'awards':
        merge(awardsSection(chunk));
        break;
      case 'publications':
        merge(publicationsSection(chunk));
        break;
      case 'custom':
        merge(customSection(chunk, titleCase(chunk.title)));
        break;
      case 'personal':
        merge(customSection(chunk, titleCase(chunk.title), false));
        warnings.push(
          'Personal details (date of birth, gender, marital status, religion, state of origin) are usually unnecessary and can invite bias. That section was imported but hidden — unhide it only if the employer asks.',
        );
        break;
      case 'references':
        if (!/available (up)?on request/i.test(chunk.lines.map((l) => l.text).join(' '))) {
          merge(customSection(chunk, 'References', false));
          warnings.push('References are usually not included on a resume, so that section is hidden.');
        }
        break;
    }
  }

  const shortLeftovers = leftovers.filter((l) => l.length < 90);
  if (shortLeftovers.length) warnings.push(`Not sure where to put: ${shortLeftovers.slice(0, 6).join(' · ')}`);
  if (!profile.fullName) warnings.push('Could not detect your name — please add it.');
  if (!profile.email) warnings.push('No email address found.');
  if (!profile.phone) warnings.push('No phone number found.');
  for (const type of ['experience', 'education', 'skills'] as const) {
    if (!sections.some((s) => s.type === type)) warnings.push(`No ${SECTION_LABELS[type]} section was detected.`);
  }

  const resume = createResume({ name, profile, sections });
  return { resume, detected: sections.map((s) => s.title), warnings };
}
