/**
 * AI writing tasks: prompts, expected JSON shapes and execution. Contact details are
 * never sent — only the content needed for the task.
 */
import { z } from 'zod';
import { formatRange } from '@/lib/model/dates';
import { nyscLine } from '@/lib/model/nysc';
import { allSkills, experienceItems, experienceMonths, sectionsOfType, summaryText } from '@/lib/model/query';
import type { CareerLevel, JobPosting, LetterTone, Resume } from '@/lib/model/schema';
import { runBuiltin } from './builtin';
import { draftDataSchema, type DraftData } from './draft';
import { extractJson } from './json';
import {
  buildPrompt,
  clip,
  MAX_BULLETS,
  MAX_COACH_ANSWERS,
  MAX_PROOFREAD_CHARS,
  MAX_PROOFREAD_LINES,
  RETRY_NOTE,
  type TaskInput,
  type TaskKind,
} from './prompts';
import { AiError, complete, type Fetcher } from './providers';
import type { ActiveProvider } from './settings';

export interface AiTask<T> {
  system: string;
  prompt: string;
  schema: z.ZodType<T>;
  /** what the built-in AI's server needs to rebuild this prompt */
  request: { kind: TaskKind; input: unknown };
  maxTokens?: number;
}

const createTask = <T, K extends TaskKind>(kind: K, input: TaskInput<K>, schema: z.ZodType<T>): AiTask<T> => ({
  ...buildPrompt(kind, input),
  schema,
  request: { kind, input },
});

/** Compact, contact-free description of the resume used as the only source of facts. */
export function resumeFacts(resume: Resume, maxChars = 6000): string {
  const out: string[] = [];
  if (resume.profile.headline) out.push(`Headline: ${resume.profile.headline}`);
  const nysc = nyscLine(resume.profile);
  if (nysc) out.push(nysc);
  const months = experienceMonths(resume);
  if (months) out.push(`Total experience: ${Math.floor(months / 12)} years ${months % 12} months`);
  const summary = summaryText(resume);
  if (summary) out.push(`Current summary: ${summary}`);
  for (const item of experienceItems(resume)) {
    out.push(`Role: ${item.title} at ${item.organization} (${formatRange(item)})`);
    for (const b of item.bullets) if (b.text.trim()) out.push(`- ${b.text.trim()}`);
  }
  for (const section of sectionsOfType(resume, 'projects')) {
    for (const item of section.items) {
      out.push(`Project: ${item.name}${item.technologies.length ? ` [${item.technologies.join(', ')}]` : ''}`);
      for (const b of item.bullets) if (b.text.trim()) out.push(`- ${b.text.trim()}`);
    }
  }
  for (const section of sectionsOfType(resume, 'education')) {
    for (const item of section.items) out.push(`Education: ${[item.degree, item.field, item.school, item.grade].filter(Boolean).join(', ')}`);
  }
  const skills = allSkills(resume);
  if (skills.length) out.push(`Skills: ${skills.join(', ')}`);
  for (const section of resume.sections) {
    if (!section.visible) continue;
    if (section.type === 'certifications') for (const c of section.items) out.push(`Certification: ${c.name} (${c.issuer})`);
    if (section.type === 'volunteer') for (const v of section.items) out.push(`Volunteering: ${v.title} at ${v.organization}. ${v.bullets.map((b) => b.text).join(' ')}`);
    if (section.type === 'awards') for (const a of section.items) out.push(`Award: ${a.title} ${a.issuer}`);
    if (section.type === 'languages') out.push(`Languages: ${section.items.map((l) => `${l.name} ${l.level}`).join(', ')}`);
  }
  return clip(out.join('\n'), maxChars);
}

/** Only the parts of a job advert a prompt needs. */
const brief = (job?: Pick<JobPosting, 'title' | 'company' | 'description'> | null) =>
  job ? { title: job.title, company: job.company, description: job.description } : null;

const strings = z.array(z.string().trim().min(1));

export function summaryTask(resume: Resume, options: { job?: JobPosting | null } = {}): AiTask<{ summaries: string[] }> {
  const { role, industry, level } = resume.target;
  return createTask(
    'summary',
    { role, industry, level, job: brief(options.job), facts: resumeFacts(resume) },
    z.object({ summaries: strings.min(1).max(5) }),
  );
}

export function bulletsTask(input: {
  bullets: string[];
  title: string;
  organization: string;
  current: boolean;
  industry?: string;
  level?: CareerLevel | '';
  job?: JobPosting | null;
}): AiTask<{ bullets: { improved: string; question?: string }[] }> {
  if (input.bullets.length > MAX_BULLETS) throw new AiError('config', `Improve up to ${MAX_BULLETS} bullet points at a time.`);
  const { bullets, title, organization, current, industry, level } = input;
  return createTask(
    'bullets',
    { bullets, title, organization, current, industry, level, job: brief(input.job) },
    z.object({
      bullets: z.array(z.object({ improved: z.string().trim().min(1), question: z.string().optional() })).length(bullets.length),
    }),
  );
}

export function skillsTask(resume: Resume, job?: JobPosting | null): AiTask<{ groups: { name: string; skills: string[] }[]; suggestions: { skill: string; evidence: string }[] }> {
  const { role, industry, level } = resume.target;
  return createTask(
    'skills',
    { role, industry, level, job: brief(job), facts: resumeFacts(resume) },
    z.object({
      groups: z.array(z.object({ name: z.string(), skills: strings })).min(1),
      suggestions: z.array(z.object({ skill: z.string(), evidence: z.string() })).default([]),
    }),
  );
}

/** As many of the lines, from the start, as one proofreading request can take. */
export function proofreadBatch(texts: string[]): string[] {
  let size = 0;
  const batch: string[] = [];
  for (const line of texts.slice(0, MAX_PROOFREAD_LINES)) {
    size += line.length;
    if (size > MAX_PROOFREAD_CHARS && batch.length) break;
    batch.push(line);
  }
  return batch;
}

export function proofreadTask(texts: string[]): AiTask<{ corrections: { index: number; text: string; reason: string }[] }> {
  return createTask(
    'proofread',
    { texts },
    z.object({
      corrections: z.array(
        z.object({ index: z.number().int().min(0).max(Math.max(0, texts.length - 1)), text: z.string().min(1), reason: z.string().default('') }),
      ),
    }),
  );
}

export function letterTask(input: {
  resume: Resume;
  job?: JobPosting | null;
  company: string;
  role: string;
  manager: string;
  notes: string;
  tone: LetterTone;
}): AiTask<{ greeting: string; paragraphs: string[]; signOff: string }> {
  const { company, role, manager, notes, tone } = input;
  return createTask(
    'letter',
    { company, role, manager, notes, tone, job: brief(input.job), facts: resumeFacts(input.resume, 4500) },
    z.object({ greeting: z.string().min(1), paragraphs: strings.min(2).max(6), signOff: z.string().min(1) }),
  );
}

export interface CoachAnswer {
  question: string;
  answer: string;
}

export function coachTask(input: {
  title: string;
  organization: string;
  current: boolean;
  answers: CoachAnswer[];
  existing: string[];
  job?: JobPosting | null;
}): AiTask<{ bullets: { text: string; question?: string }[]; skills: string[] }> {
  const { title, organization, current, answers } = input;
  return createTask(
    'coach',
    { title, organization, current, answers: answers.slice(0, MAX_COACH_ANSWERS), existing: input.existing.slice(0, MAX_BULLETS), job: brief(input.job) },
    z.object({
      bullets: z
        .array(z.object({ text: z.string().trim().min(1), question: z.string().optional() }))
        .min(1)
        .max(8),
      skills: z.array(z.string()).default([]),
    }),
  );
}

/** First-draft resume from conversation answers (the "draft by conversation" flow). */
export function draftTask(answers: CoachAnswer[]): AiTask<DraftData> {
  return createTask('draft', { answers: answers.slice(0, 8) }, draftDataSchema);
}

export function interviewTask(resume: Resume, job: JobPosting): AiTask<{ questions: { question: string; why: string; points: string[] }[] }> {
  return createTask(
    'interview',
    { job: brief(job)!, facts: resumeFacts(resume) },
    z.object({
      questions: z
        .array(z.object({ question: z.string().trim().min(1), why: z.string().default(''), points: strings.default([]) }))
        .min(3)
        .max(12),
    }),
  );
}

const aiPaperQuestion = z.object({
  section: z.enum(['Numerical reasoning', 'Verbal reasoning', 'Logic', 'General knowledge', 'Career scenarios']),
  prompt: z.string().trim().min(10),
  options: z.array(z.string().trim().min(1)).length(4),
  answerIndex: z.number().int().min(0).max(3),
  explanation: z.string().trim().min(10),
});

export type AiPaperQuestion = z.infer<typeof aiPaperQuestion>;

/**
 * A fresh aptitude paper for Test Sprint: the blueprint says how many of each
 * section, and `avoid` lists prompts this person has already practised so the
 * AI writes new ones instead of repeats. Only the career label, level and
 * those question titles are sent — nothing personal.
 */
export function aptitudeTask(input: {
  career: string;
  level?: string;
  blueprint: { numerical: number; verbal: number; logic: number; gk: number; scenarios: number };
  avoid?: string[];
}): AiTask<{ questions: AiPaperQuestion[] }> {
  const career = input.career.trim();
  if (!career) throw new AiError('config', 'Choose a career first, then start your paper.');
  return createTask(
    'testprep',
    {
      career,
      level: input.level ?? '',
      numerical: input.blueprint.numerical,
      verbal: input.blueprint.verbal,
      logic: input.blueprint.logic,
      gk: input.blueprint.gk,
      scenarios: input.blueprint.scenarios,
      avoid: (input.avoid ?? []).slice(0, 40),
    },
    z.object({ questions: z.array(aiPaperQuestion).min(4).max(14) }),
  );
}

export interface AiRun<T> {
  data: T;
  model: string;
  provider: ActiveProvider['id'];
}

function parseReply<T>(reply: string, schema: z.ZodType<T>): T | null {
  try {
    const parsed = schema.safeParse(extractJson(reply));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export async function runTask<T>(active: ActiveProvider, task: AiTask<T>, signal?: AbortSignal, fetcher?: Fetcher): Promise<AiRun<T>> {
  const ask = (retry: boolean) => {
    if (active.id === 'builtin') return runBuiltin(task.request, { retry, signal, fetcher });
    const prompt = retry ? `${task.prompt}\n\n${RETRY_NOTE}` : task.prompt;
    return complete(active.id, active.config, { system: task.system, prompt, json: true, signal, maxTokens: task.maxTokens }, fetcher);
  };
  const data = parseReply(await ask(false), task.schema) ?? parseReply(await ask(true), task.schema);
  if (!data) throw new AiError('bad-response', 'The AI reply was not in the expected format. Try again or choose another model.');
  return { data, provider: active.id, model: active.config.model };
}
