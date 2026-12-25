import { z } from 'zod';
import { DATE_FORMATS, profileSchema } from '@/lib/model/schema';
import { database } from './db';
import { emitChange } from './events';

export const applicationAnswerSchema = z.object({
  id: z.string().default(''),
  question: z.string().default(''),
  answer: z.string().default(''),
});
export type ApplicationAnswer = z.infer<typeof applicationAnswerSchema>;

export const bulletBankEntrySchema = z.object({
  id: z.string().default(''),
  text: z.string().default(''),
  /** loose grouping, e.g. "Leadership" or "Finance" — free text, your words */
  category: z.string().default(''),
  tags: z.array(z.string()).default([]),
  createdAt: z.string().default(''),
});
export type BulletBankEntry = z.infer<typeof bulletBankEntrySchema>;

export const contactSchema = z.object({
  id: z.string().default(''),
  name: z.string().default(''),
  /** e.g. "Hiring Manager", "Mrs Bello (recruiter)" */
  role: z.string().default(''),
  company: z.string().default(''),
  email: z.string().default(''),
  phone: z.string().default(''),
  notes: z.string().default(''),
  createdAt: z.string().default(''),
});
export type Contact = z.infer<typeof contactSchema>;

export const preferencesSchema = z.object({
  paperSize: z.enum(['a4', 'letter']).default('a4'),
  dateFormat: z.enum(DATE_FORMATS).default('MMM yyyy'),
  spelling: z.enum(['en-GB', 'en-US']).default('en-GB'),
  /** Contact details used to pre-fill new resumes. */
  profile: profileSchema.default(() => profileSchema.parse({})),
  /** Reusable answers for application forms (notice period, salary expectation…). */
  applicationAnswers: z.array(applicationAnswerSchema).default([]),
  /** Master bullet bank: proven achievement lines kept for reuse across resumes. */
  bulletBank: z.array(bulletBankEntrySchema).default([]),
  /** People met through applications — recruiters, hiring managers, referrers. */
  contacts: z.array(contactSchema).default([]),
});
export type Preferences = z.infer<typeof preferencesSchema>;

export function defaultPreferences(): Preferences {
  // Many phones outside the US report "en-US", so the time zone must agree too.
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone ?? '';
  const us =
    typeof navigator !== 'undefined' && navigator.language === 'en-US' && /^(America\/|US\/|Pacific\/Honolulu)/.test(zone);
  return preferencesSchema.parse(us ? { paperSize: 'letter', spelling: 'en-US' } : {});
}

export async function readSetting<T>(key: string, schema: z.ZodType<T>, fallback: () => T): Promise<T> {
  const stored = await (await database()).get('kv', key);
  if (stored === undefined) return fallback();
  const parsed = schema.safeParse(stored);
  return parsed.success ? parsed.data : fallback();
}

export async function writeSetting(key: string, value: unknown) {
  await (await database()).put('kv', value, key);
  emitChange('settings');
}

export const loadPreferences = () => readSetting('preferences', preferencesSchema, defaultPreferences);
export const savePreferences = (value: Preferences) => writeSetting('preferences', preferencesSchema.parse(value));
