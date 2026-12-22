/**
 * AI writing tasks: prompts, expected JSON shapes and execution. Contact details are
 * never sent — only the content needed for the task.
 */
import { z } from 'zod';
import { formatRange } from '@/lib/model/dates';
import { allSkills, experienceItems, experienceMonths, sectionsOfType, summaryText } from '@/lib/model/query';
import type { CareerLevel, JobPosting, LetterTone, Resume } from '@/lib/model/schema';
import { AiError, complete, type Fetcher } from './providers';
import type { ActiveProvider } from './settings';
import { extractJson } from './json';

export interface AiTask<T> {
  system: string;
  prompt: string;
  schema: z.ZodType<T>;
  maxTokens?: number;
}

const RULES = `You are an expert resume writer. Rules you must never break:
1. Use only facts stated in the input. Never invent employers, job titles, dates, qualifications, certifications, tools, skills, numbers, percentages, achievements or company information.
2. If a figure would strengthen a line but none is given, do not make one up; ask for it in a "question" field instead.
3. Write plain, specific, confident English. Avoid clichés such as "team player", "hard-working", "go-getter", "dynamic" or "passionate".
4. Resume bullets and summaries use no first-person pronouns.
5. Reply with only one JSON object in the requested shape.`;

const clip = (s: string, max: number) => (s.length > max ? `${s.slice(0, max)}…` : s);

/** Compact, contact-free description of the resume used as the only source of facts. */
export function resumeFacts(resume: Resume, maxChars = 6000): string {
  const out: string[] = [];
  if (resume.profile.headline) out.push(`Headline: ${resume.profile.headline}`);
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

const jobBrief = (job?: JobPosting | null, max = 3000) =>
  job?.description ? `\nTarget job: ${job.title} at ${job.company}\nJob description:\n${clip(job.description, max)}` : '';

const audience = (industry?: string, level?: CareerLevel | '', role?: string) =>
  [role && `Target role: ${role}`, industry && `Industry: ${industry}`, level && `Career level: ${level}`].filter(Boolean).join('\n');

const strings = z.array(z.string().trim().min(1));

export function summaryTask(resume: Resume, options: { job?: JobPosting | null } = {}): AiTask<{ summaries: string[] }> {
  const { role, industry, level } = resume.target;
  return {
    system: RULES,
    prompt: `Write 3 different professional summaries (40-70 words each) for this person. Mention only skills and results that appear in the facts.
${audience(industry, level, role)}${jobBrief(options.job)}

Facts:
${resumeFacts(resume)}

JSON shape: {"summaries": ["...", "...", "..."]}`,
    schema: z.object({ summaries: strings.min(1).max(5) }),
  };
}

export interface BulletInput {
  text: string;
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
  const list = input.bullets.map((b, i) => `${i + 1}. ${b}`).join('\n');
  return {
    system: RULES,
    prompt: `Rewrite each resume bullet as a clear, achievement-focused line that starts with a strong action verb, ${input.current ? 'present tense for ongoing duties and past tense for completed results' : 'past tense'}. Keep every fact; do not add new ones. Do not merge or drop bullets.
Role: ${input.title} at ${input.organization}
${audience(input.industry, input.level)}${input.job ? `${jobBrief(input.job, 1500)}\nUse the job's wording only where it truthfully describes the bullet.` : ''}

Bullets:
${list}

JSON shape: {"bullets": [{"improved": "...", "question": "optional question that would make it measurable"}]} with exactly ${input.bullets.length} items in order.`,
    schema: z.object({
      bullets: z
        .array(z.object({ improved: z.string().trim().min(1), question: z.string().optional() }))
        .length(input.bullets.length),
    }),
  };
}

export function skillsTask(resume: Resume, job?: JobPosting | null): AiTask<{ groups: { name: string; skills: string[] }[]; suggestions: { skill: string; evidence: string }[] }> {
  return {
    system: RULES,
    prompt: `Organise this person's skills into 2-5 short categories${job ? ', ordering the most relevant to the target job first' : ''}. Separately, suggest skills that are clearly demonstrated in their experience but not listed, quoting the evidence.
${audience(resume.target.industry, resume.target.level, resume.target.role)}${jobBrief(job, 2000)}

Facts:
${resumeFacts(resume)}

JSON shape: {"groups": [{"name": "...", "skills": ["..."]}], "suggestions": [{"skill": "...", "evidence": "..."}]}`,
    schema: z.object({
      groups: z.array(z.object({ name: z.string(), skills: strings })).min(1),
      suggestions: z.array(z.object({ skill: z.string(), evidence: z.string() })).default([]),
    }),
  };
}

export function proofreadTask(texts: string[]): AiTask<{ corrections: { index: number; text: string; reason: string }[] }> {
  return {
    system: RULES,
    prompt: `Proofread these resume lines for spelling, grammar, punctuation and clarity. Return only the lines that need changes, preserving their meaning and facts. Keep the writer's spelling convention (British or American).

${texts.map((t, i) => `${i}. ${t}`).join('\n')}

JSON shape: {"corrections": [{"index": 0, "text": "corrected line", "reason": "short reason"}]} (empty array if nothing needs changing)`,
    schema: z.object({
      corrections: z.array(z.object({ index: z.number().int().min(0).max(Math.max(0, texts.length - 1)), text: z.string().min(1), reason: z.string().default('') })),
    }),
  };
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
  const words = input.tone === 'concise' ? '150-200' : '250-320';
  return {
    system: `${RULES}
For cover letters you write in the first person. Never open with "I am writing to apply", "My name is" or similar generic lines; open with something specific about the role and the applicant's fit. Only state things about the company that appear in the job description or the applicant's notes.`,
    prompt: `Write a ${input.tone} cover letter of ${words} words in 3-4 paragraphs.
Company: ${input.company || '(not given)'}
Role: ${input.role || '(not given)'}
Hiring manager: ${input.manager || '(unknown)'}
Applicant's notes about the company or motivation: ${input.notes || '(none — do not invent reasons)'}
${jobBrief(input.job, 3000)}

Applicant facts:
${resumeFacts(input.resume, 4500)}

JSON shape: {"greeting": "Dear ...,", "paragraphs": ["..."], "signOff": "Kind regards,"}`,
    schema: z.object({ greeting: z.string().min(1), paragraphs: strings.min(2).max(6), signOff: z.string().min(1) }),
  };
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
  const request = { system: task.system, prompt: task.prompt, json: true, signal, maxTokens: task.maxTokens };
  let data = parseReply(await complete(active.id, active.config, request, fetcher), task.schema);
  if (!data) {
    const retry = { ...request, prompt: `${task.prompt}\n\nReply again with only the JSON object in exactly the requested shape.` };
    data = parseReply(await complete(active.id, active.config, retry, fetcher), task.schema);
  }
  if (!data) throw new AiError('bad-response', 'The AI reply was not in the expected format. Try again or choose another model.');
  return { data, provider: active.id, model: active.config.model };
}
