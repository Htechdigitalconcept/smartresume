import { newId, nowIso } from './ids';
import {
  designSchema,
  jobPostingSchema,
  profileSchema,
  targetSchema,
  type CoverLetter,
  type DesignSettings,
  type JobPosting,
  type ItemOf,
  type ItemSectionType,
  type Profile,
  type Resume,
  type Section,
  type SectionType,
  type Target,
} from './schema';

export const SECTION_LABELS: Record<SectionType, string> = {
  summary: 'Professional Summary',
  experience: 'Work Experience',
  education: 'Education',
  skills: 'Skills',
  projects: 'Projects',
  certifications: 'Certifications',
  languages: 'Languages',
  awards: 'Awards',
  volunteer: 'Volunteer Experience',
  publications: 'Publications',
  custom: 'Additional Information',
};

export const bullet = (text = '') => ({ id: newId(), text });

export function createItem<T extends ItemSectionType>(type: T): ItemOf<T> {
  const id = newId();
  const range = { start: '', end: '', current: false };
  const factories: { [K in ItemSectionType]: () => ItemOf<K> } = {
    experience: () => ({ id, title: '', organization: '', location: '', ...range, bullets: [bullet()] }),
    volunteer: () => ({ id, title: '', organization: '', location: '', ...range, bullets: [bullet()] }),
    education: () => ({ id, degree: '', field: '', school: '', location: '', grade: '', ...range, bullets: [] }),
    skills: () => ({ id, name: '', skills: [] }),
    projects: () => ({ id, name: '', role: '', link: '', technologies: [], ...range, bullets: [bullet()] }),
    certifications: () => ({ id, name: '', issuer: '', date: '', expires: '', credentialId: '', link: '' }),
    languages: () => ({ id, name: '', level: '' }),
    awards: () => ({ id, title: '', issuer: '', date: '', description: '' }),
    publications: () => ({ id, title: '', authors: '', venue: '', date: '', link: '', description: '' }),
    custom: () => ({ id, heading: '', subheading: '', date: '', bullets: [bullet()] }),
  };
  return factories[type]() as ItemOf<T>;
}

export function createSection(type: SectionType, title?: string): Section {
  const base = { id: newId(), title: title ?? SECTION_LABELS[type], visible: true };
  if (type === 'summary') return { ...base, type, content: '' };
  return { ...base, type, items: [] } as Section;
}

export interface CreateResumeOptions {
  name?: string;
  profile?: Partial<Profile>;
  design?: Partial<DesignSettings>;
  target?: Partial<Target>;
  sections?: Section[];
  /** Section types (in order) to create when `sections` is not provided. */
  sectionTypes?: SectionType[];
}

export const DEFAULT_SECTION_ORDER: SectionType[] = ['summary', 'experience', 'education', 'skills'];

export function createResume(options: CreateResumeOptions = {}): Resume {
  const now = nowIso();
  const sections =
    options.sections ??
    (options.sectionTypes ?? DEFAULT_SECTION_ORDER).map((type) => {
      const section = createSection(type);
      if (section.type !== 'summary' && (type === 'experience' || type === 'education')) {
        (section.items as unknown[]).push(createItem(type));
      }
      if (section.type === 'skills') section.items.push(createItem('skills'));
      return section;
    });

  return {
    schemaVersion: 1,
    id: newId(),
    name: options.name ?? 'Untitled resume',
    createdAt: now,
    updatedAt: now,
    profile: profileSchema.parse(options.profile ?? {}),
    sections,
    design: designSchema.parse(options.design ?? {}),
    target: targetSchema.parse(options.target ?? {}),
  };
}

/** Deep copy with fresh ids everywhere, so edits to the copy never collide with the original. */
export function duplicateResume(source: Resume, name: string): Resume {
  const copy: Resume = structuredClone(source);
  const now = nowIso();
  copy.id = newId();
  copy.name = name;
  copy.createdAt = now;
  copy.updatedAt = now;
  for (const section of copy.sections) {
    section.id = newId();
    if (section.type === 'summary') continue;
    for (const item of section.items) {
      item.id = newId();
      if ('bullets' in item) for (const b of item.bullets) b.id = newId();
    }
  }
  for (const extra of copy.profile.extras) extra.id = newId();
  return copy;
}

export function createJob(partial: Partial<JobPosting> = {}): JobPosting {
  const now = nowIso();
  return jobPostingSchema.parse({ id: newId(), createdAt: now, updatedAt: now, ...partial });
}

export function createCoverLetter(partial: Partial<CoverLetter> = {}): CoverLetter {
  const now = nowIso();
  return {
    id: newId(),
    name: 'Cover letter',
    resumeId: '',
    jobId: '',
    company: '',
    role: '',
    hiringManager: '',
    companyAddress: '',
    companyNotes: '',
    tone: 'professional',
    greeting: '',
    paragraphs: [],
    signOff: '',
    source: 'manual',
    createdAt: now,
    updatedAt: now,
    ...partial,
  };
}
