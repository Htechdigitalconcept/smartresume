/**
 * Resume data model. Zod schemas are the single source of truth: TypeScript types are
 * inferred from them, and everything entering the app (backups, imports, AI output,
 * cloud sync) is validated against them.
 */
import { z } from 'zod';

const text = z.string().default('');
const id = z.string().min(1);

export const TEMPLATE_IDS = [
  'modern',
  'minimalist',
  'executive',
  'graduate',
  'creative',
  'technical',
  'academic',
  'international',
  'classic',
  'compact',
  'public',
  'ledger',
  'translator',
  'editorial',
  'bold',
  'elegant',
  'fresh',
  'campus',
  'warm',
  'swiss',
  'meridian',
  'slate',
  'aurora',
  'heritage',
  'terminal',
  'coastal',
  'onyx',
  'pearl',
  'sapphire',
  'velvet',
  'carbon',
  'ivory',
  'monarch',
  'sable',
  'glacier',
  'obsidian',
  'vertex',
  'gilded',
  'harbor',
  'regent',
  'crest',
  'viceroy',
  'sovereign',
  'bastion',
  'pinnacle',
  'cornerstone',
  'embassy',
  'tribunal',
  'atlas',
  'forum',
  'citadel',
  'regency',
  'senate',
  'marble',
  'bronze',
  'copper',
  'pewter',
  'mahogany',
  'walnut',
  'sterling',
  'prism',
  'ember',
  'lagoon',
  'solstice',
  'eclipse',
  'zenith',
  'apex',
  'flux',
  'chroma',
  'aura',
  'lumen',
  'mosaic',
  'vivid',
  'nova',
  'orbit',
  'halo',
  'flare',
  'bloom',
  'drift',
  'pulse',
  'pixel',
  'vector',
  'binary',
  'circuit',
  'matrix',
  'kernel',
  'syntax',
  'logic',
  'cobalt',
  'quartz',
  'granite',
  'basalt',
  'shale',
  'flint',
  'jet',
  'graphite',
  'zinc',
  'cipher',
  'delta',
  'axiom',
] as const;
export type TemplateId = (typeof TEMPLATE_IDS)[number];

export const FONT_IDS = [
  'inter',
  'source-sans',
  'carlito',
  'plex-sans',
  'noto-sans',
  'source-serif',
  'garamond',
  'merriweather',
  'noto-serif',
] as const;
export type FontId = (typeof FONT_IDS)[number];

export const CAREER_LEVELS = ['student', 'entry', 'mid', 'senior', 'lead', 'executive', 'career-change'] as const;
export type CareerLevel = (typeof CAREER_LEVELS)[number];

/** Where the resume is aimed — drives "Japa mode" market-fit guidance in Resume check. */
export const TARGET_COUNTRIES = ['NG', 'UK', 'US', 'CA'] as const;
export type TargetCountry = (typeof TARGET_COUNTRIES)[number];

export const bulletSchema = z.object({ id, text });
export type Bullet = z.infer<typeof bulletSchema>;

const bullets = z.array(bulletSchema).default([]);

/** Dates are stored as "YYYY-MM", "YYYY" or "" (unknown). */
const dateRange = {
  start: text,
  end: text,
  current: z.boolean().default(false),
};

export const experienceItemSchema = z.object({
  id,
  title: text,
  organization: text,
  location: text,
  ...dateRange,
  bullets,
});
export type ExperienceItem = z.infer<typeof experienceItemSchema>;

export const educationItemSchema = z.object({
  id,
  degree: text,
  field: text,
  school: text,
  location: text,
  grade: text,
  ...dateRange,
  bullets,
});
export type EducationItem = z.infer<typeof educationItemSchema>;

export const skillGroupSchema = z.object({
  id,
  name: text,
  skills: z.array(z.string()).default([]),
});
export type SkillGroup = z.infer<typeof skillGroupSchema>;

export const projectItemSchema = z.object({
  id,
  name: text,
  role: text,
  link: text,
  technologies: z.array(z.string()).default([]),
  ...dateRange,
  bullets,
});
export type ProjectItem = z.infer<typeof projectItemSchema>;

export const certificationItemSchema = z.object({
  id,
  name: text,
  issuer: text,
  date: text,
  expires: text,
  credentialId: text,
  link: text,
});
export type CertificationItem = z.infer<typeof certificationItemSchema>;

export const languageItemSchema = z.object({ id, name: text, level: text });
export type LanguageItem = z.infer<typeof languageItemSchema>;

export const awardItemSchema = z.object({
  id,
  title: text,
  issuer: text,
  date: text,
  description: text,
});
export type AwardItem = z.infer<typeof awardItemSchema>;

export const publicationItemSchema = z.object({
  id,
  title: text,
  authors: text,
  venue: text,
  date: text,
  link: text,
  description: text,
});
export type PublicationItem = z.infer<typeof publicationItemSchema>;

export const customItemSchema = z.object({
  id,
  heading: text,
  subheading: text,
  date: text,
  bullets,
});
export type CustomItem = z.infer<typeof customItemSchema>;

const sectionBase = {
  id,
  title: text,
  visible: z.boolean().default(true),
};

export const sectionSchema = z.discriminatedUnion('type', [
  z.object({ ...sectionBase, type: z.literal('summary'), content: text }),
  z.object({ ...sectionBase, type: z.literal('experience'), items: z.array(experienceItemSchema).default([]) }),
  z.object({ ...sectionBase, type: z.literal('education'), items: z.array(educationItemSchema).default([]) }),
  z.object({ ...sectionBase, type: z.literal('skills'), items: z.array(skillGroupSchema).default([]) }),
  z.object({ ...sectionBase, type: z.literal('projects'), items: z.array(projectItemSchema).default([]) }),
  z.object({ ...sectionBase, type: z.literal('certifications'), items: z.array(certificationItemSchema).default([]) }),
  z.object({ ...sectionBase, type: z.literal('languages'), items: z.array(languageItemSchema).default([]) }),
  z.object({ ...sectionBase, type: z.literal('awards'), items: z.array(awardItemSchema).default([]) }),
  z.object({ ...sectionBase, type: z.literal('volunteer'), items: z.array(experienceItemSchema).default([]) }),
  z.object({ ...sectionBase, type: z.literal('publications'), items: z.array(publicationItemSchema).default([]) }),
  z.object({ ...sectionBase, type: z.literal('custom'), items: z.array(customItemSchema).default([]) }),
]);
export type Section = z.infer<typeof sectionSchema>;
export type SectionType = Section['type'];
export type SectionOf<T extends SectionType> = Extract<Section, { type: T }>;
export type ItemSectionType = Exclude<SectionType, 'summary'>;
export type ItemOf<T extends ItemSectionType> = SectionOf<T>['items'][number];

/** Nigeria's national service: the certificates employers ask about, or where you are in it. */
export const NYSC_STATUSES = ['completed', 'exempted', 'excluded', 'serving', 'awaiting'] as const;
export type NyscStatus = (typeof NYSC_STATUSES)[number];

export const profileSchema = z.object({
  fullName: text,
  headline: text,
  email: text,
  phone: text,
  location: text,
  website: text,
  linkedin: text,
  github: text,
  portfolio: text,
  timezone: text,
  workAuthorization: text,
  availability: text,
  nysc: z.enum([...NYSC_STATUSES, '']).default(''),
  nyscYear: text,
  extras: z.array(z.object({ id, label: text, value: text })).default([]),
});
export type Profile = z.infer<typeof profileSchema>;

export const DATE_FORMATS = ['MMM yyyy', 'MMMM yyyy', 'MM/yyyy', 'yyyy'] as const;
export type DateFormat = (typeof DATE_FORMATS)[number];

export const designSchema = z.object({
  templateId: z.enum(TEMPLATE_IDS).default('modern'),
  fontId: z.enum(FONT_IDS).default('inter'),
  fontSize: z.number().min(8).max(12.5).default(10),
  accentColor: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .default('#2563eb'),
  sectionSpacing: z.number().min(0.5).max(2).default(1),
  lineHeight: z.number().min(1.1).max(1.7).default(1.35),
  marginMm: z.number().min(8).max(30).default(16),
  paperSize: z.enum(['a4', 'letter']).default('a4'),
  dateFormat: z.enum(DATE_FORMATS).default('MMM yyyy'),
});
export type DesignSettings = z.infer<typeof designSchema>;

export const targetSchema = z.object({
  role: text,
  industry: text,
  level: z.enum([...CAREER_LEVELS, '']).default(''),
  country: z.enum(TARGET_COUNTRIES).default('NG'),
  jobId: text,
});
export type Target = z.infer<typeof targetSchema>;

export const resumeSchema = z.object({
  schemaVersion: z.literal(1).default(1),
  id,
  name: text,
  createdAt: z.string(),
  updatedAt: z.string(),
  profile: profileSchema.default(() => profileSchema.parse({})),
  sections: z.array(sectionSchema).default([]),
  design: designSchema.default(() => designSchema.parse({})),
  target: targetSchema.default(() => targetSchema.parse({})),
});
export type Resume = z.infer<typeof resumeSchema>;

export const VERSION_REASONS = ['manual', 'before-ai', 'before-restore', 'before-tailor', 'imported'] as const;
export type VersionReason = (typeof VERSION_REASONS)[number];

export const resumeVersionSchema = z.object({
  id,
  resumeId: id,
  label: text,
  reason: z.enum(VERSION_REASONS).default('manual'),
  createdAt: z.string(),
  data: resumeSchema,
});
export type ResumeVersion = z.infer<typeof resumeVersionSchema>;

/** Where an application has got to; 'saved' means not applied yet. */
export const APPLICATION_STATUSES = ['saved', 'applied', 'interview', 'offer', 'closed'] as const;
export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];

export const interviewQuestionSchema = z.object({
  question: text,
  why: text,
  points: z.array(z.string()).default([]),
});
export type InterviewQuestion = z.infer<typeof interviewQuestionSchema>;

export const interviewPrepSchema = z.object({
  resumeId: text,
  createdAt: z.string(),
  source: z.enum(['ai', 'rules']),
  questions: z.array(interviewQuestionSchema).default([]),
});
export type InterviewPrep = z.infer<typeof interviewPrepSchema>;

export const jobPostingSchema = z.object({
  id,
  title: text,
  company: text,
  description: text,
  /** optional job advert URL and closing date (YYYY-MM-DD) */
  url: text,
  closingOn: text,
  status: z.enum(APPLICATION_STATUSES).default('saved'),
  /** dates as YYYY-MM-DD, or '' */
  appliedOn: text,
  followUpOn: text,
  /** the resume and letter that were sent */
  resumeId: text,
  letterId: text,
  /** People to chase or thank for this job (ids into the contacts list). */
  contactIds: z.array(z.string()).default([]),
  /** copy of that resume kept at the time, in this browser's version history */
  sentVersionId: text,
  notes: text,
  /** pay as written — free text on purpose ("₦300k–400k/mo", "$2,000", "negotiable") */
  advertisedSalary: text,
  expectedSalary: text,
  offeredSalary: text,
  interview: interviewPrepSchema.nullable().default(null),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type JobPosting = z.infer<typeof jobPostingSchema>;

export const LETTER_TONES = ['professional', 'enthusiastic', 'concise', 'formal'] as const;
export type LetterTone = (typeof LETTER_TONES)[number];

export const coverLetterSchema = z.object({
  id,
  name: text,
  resumeId: text,
  jobId: text,
  company: text,
  role: text,
  hiringManager: text,
  companyAddress: text,
  companyNotes: text,
  tone: z.enum(LETTER_TONES).default('professional'),
  greeting: text,
  paragraphs: z.array(z.string()).default([]),
  signOff: text,
  source: z.enum(['rules', 'ai', 'manual']).default('manual'),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type CoverLetter = z.infer<typeof coverLetterSchema>;

export const activitySchema = z.object({
  id,
  at: z.string(),
  type: z.enum(['create', 'import', 'export', 'edit', 'duplicate', 'delete', 'ats', 'tailor', 'letter', 'restore', 'sync']),
  message: text,
  resumeId: text,
});
export type Activity = z.infer<typeof activitySchema>;
