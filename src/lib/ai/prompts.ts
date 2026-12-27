/**
 * Prompts for every AI task, built from plain text inputs.
 *
 * The browser uses them with your own AI provider. The built-in AI's server (worker/)
 * imports this file and rebuilds the prompt from the same inputs, so it can only be asked
 * to do these resume tasks. Keep it free of browser APIs and app imports.
 */
import { z } from 'zod';

const RULES = `You are an expert resume writer. Rules you must never break:
1. Use only facts stated in the input. Never invent employers, job titles, dates, qualifications, certifications, tools, skills, numbers, percentages, achievements or company information.
2. If a figure would strengthen a line but none is given, do not make one up; ask for it in a "question" field instead.
3. Write plain, specific, confident English. Avoid clichés such as "team player", "hard-working", "go-getter", "dynamic" or "passionate".
4. Resume bullets and summaries use no first-person pronouns.
5. Reply with only one JSON object in the requested shape.`;

export const clip = (s: string, max: number) => (s.length > max ? `${s.slice(0, max)}…` : s);

const text = (max: number) =>
  z
    .string()
    .default('')
    .transform((s) => clip(s, max));

const job = z.object({ title: text(200), company: text(200), description: text(4000) });
const optionalJob = job.nullish();
type Job = z.output<typeof optionalJob>;

/** Limits that the screens respect too, so a request is never refused for its size. */
export const MAX_BULLETS = 20;
/** Generous, because the rewrite of a shortened bullet would lose the rest of it. */
const MAX_BULLET_CHARS = 1500;
export const MAX_PROOFREAD_LINES = 60;
export const MAX_PROOFREAD_CHARS = 8000;
/** Longer lines are left out: a correction of a shortened line would delete the rest. */
export const MAX_PROOFREAD_LINE = 1500;
export const MAX_COACH_ANSWERS = 8;

export const INPUTS = {
  summary: z.object({ role: text(150), industry: text(100), level: text(40), job: optionalJob, facts: text(6000) }),
  bullets: z.object({
    bullets: z.array(text(MAX_BULLET_CHARS)).min(1).max(MAX_BULLETS),
    title: text(200),
    organization: text(200),
    current: z.boolean().default(false),
    industry: text(100),
    level: text(40),
    job: optionalJob,
  }),
  skills: z.object({ role: text(150), industry: text(100), level: text(40), job: optionalJob, facts: text(6000) }),
  proofread: z.object({ texts: z.array(z.string().max(MAX_PROOFREAD_LINE)).min(1).max(MAX_PROOFREAD_LINES) }),
  letter: z.object({
    company: text(200),
    role: text(200),
    manager: text(120),
    notes: text(1500),
    tone: z.enum(['professional', 'enthusiastic', 'concise', 'formal']).default('professional'),
    job: optionalJob,
    facts: text(4500),
  }),
  coach: z.object({
    title: text(200),
    organization: text(200),
    current: z.boolean().default(false),
    answers: z
      .array(z.object({ question: text(300), answer: text(800) }))
      .min(1)
      .max(MAX_COACH_ANSWERS),
    existing: z.array(text(400)).max(MAX_BULLETS).default([]),
    job: optionalJob,
  }),
  interview: z.object({ job, facts: text(6000) }),
  draft: z.object({
    answers: z
      .array(z.object({ question: text(300), answer: text(800) }))
      .min(1)
      .max(8),
  }),
  testprep: z.object({
    career: text(120),
    level: text(60),
    numerical: z.number().int().min(0).max(6).default(4),
    verbal: z.number().int().min(0).max(6).default(2),
    logic: z.number().int().min(0).max(6).default(2),
    gk: z.number().int().min(0).max(4).default(1),
    scenarios: z.number().int().min(0).max(6).default(3),
    avoid: z.array(text(180)).max(40).default([]),
  }),
};

export type TaskKind = keyof typeof INPUTS;
export type TaskInput<K extends TaskKind> = z.input<(typeof INPUTS)[K]>;
type Parsed<K extends TaskKind> = z.output<(typeof INPUTS)[K]>;

export const isTaskKind = (value: unknown): value is TaskKind => typeof value === 'string' && Object.hasOwn(INPUTS, value);

/** Longest answer each task may produce when the built-in AI runs it. */
export const MAX_OUTPUT_TOKENS: Record<TaskKind, number> = {
  summary: 700,
  bullets: 1500,
  skills: 1000,
  proofread: 1800,
  letter: 1200,
  coach: 900,
  interview: 2200,
  draft: 1800,
  testprep: 3000,
};

export const RETRY_NOTE = 'Reply again with only the JSON object in exactly the requested shape.';

const jobBrief = (value: Job, max = 3000) =>
  value?.description ? `\nTarget job: ${value.title} at ${value.company}\nJob description:\n${clip(value.description, max)}` : '';

const audience = (industry: string, level: string, role = '') =>
  [role && `Target role: ${role}`, industry && `Industry: ${industry}`, level && `Career level: ${level}`].filter(Boolean).join('\n');

interface Prompt {
  system: string;
  prompt: string;
}

const BUILDERS: { [K in TaskKind]: (input: Parsed<K>) => Prompt } = {
  summary: (i) => ({
    system: RULES,
    prompt: `Write 3 different professional summaries (40-70 words each) for this person. Mention only skills and results that appear in the facts.
${audience(i.industry, i.level, i.role)}${jobBrief(i.job)}

Facts:
${i.facts}

JSON shape: {"summaries": ["...", "...", "..."]}`,
  }),

  bullets: (i) => ({
    system: RULES,
    prompt: `Rewrite each resume bullet as a clear, achievement-focused line that starts with a strong action verb, ${i.current ? 'present tense for ongoing duties and past tense for completed results' : 'past tense'}. Keep every fact; do not add new ones. Do not merge or drop bullets.
Role: ${i.title} at ${i.organization}
${audience(i.industry, i.level)}${i.job ? `${jobBrief(i.job, 1500)}\nUse the job's wording only where it truthfully describes the bullet.` : ''}

Bullets:
${i.bullets.map((b, n) => `${n + 1}. ${b}`).join('\n')}

JSON shape: {"bullets": [{"improved": "...", "question": "optional question that would make it measurable"}]} with exactly ${i.bullets.length} items in order.`,
  }),

  skills: (i) => ({
    system: RULES,
    prompt: `Organise this person's skills into 2-5 short categories${i.job ? ', ordering the most relevant to the target job first' : ''}. Separately, suggest skills that are clearly demonstrated in their experience but not listed, quoting the evidence.
${audience(i.industry, i.level, i.role)}${jobBrief(i.job, 2000)}

Facts:
${i.facts}

JSON shape: {"groups": [{"name": "...", "skills": ["..."]}], "suggestions": [{"skill": "...", "evidence": "..."}]}`,
  }),

  proofread: (i) => ({
    system: RULES,
    prompt: `Proofread these resume lines for spelling, grammar, punctuation and clarity. Return only the lines that need changes, preserving their meaning and facts. Keep the writer's spelling convention (British or American).

${i.texts.map((t, n) => `${n}. ${t}`).join('\n')}

JSON shape: {"corrections": [{"index": 0, "text": "corrected line", "reason": "short reason"}]} (empty array if nothing needs changing)`,
  }),

  letter: (i) => ({
    system: `${RULES}
For cover letters you write in the first person. Never open with "I am writing to apply", "My name is" or similar generic lines; open with something specific about the role and the applicant's fit. Only state things about the company that appear in the job description or the applicant's notes.`,
    prompt: `Write a ${i.tone} cover letter of ${i.tone === 'concise' ? '150-200' : '250-320'} words in 3-4 paragraphs.
Company: ${i.company || '(not given)'}
Role: ${i.role || '(not given)'}
Hiring manager: ${i.manager || '(unknown)'}
Applicant's notes about the company or motivation: ${i.notes || '(none — do not invent reasons)'}
${jobBrief(i.job, 3000)}

Applicant facts:
${i.facts}

JSON shape: {"greeting": "Dear ...,", "paragraphs": ["..."], "signOff": "Kind regards,"}`,
  }),

  coach: (i) => ({
    system: RULES,
    prompt: `A person described one of their jobs in everyday words. Turn their answers into 3 to 5 strong resume bullet points.
Role: ${i.title || '(not given)'} at ${i.organization || '(not given)'}
${i.current ? 'This is their current job: use present tense for ongoing duties and past tense for completed results.' : 'This job has ended: use past tense.'}${jobBrief(i.job, 1500)}

Their answers:
${i.answers.map((a) => `Q: ${a.question}\nA: ${a.answer}`).join('\n')}
${i.existing.length ? `\nBullets already on the resume (do not repeat them):\n${i.existing.map((b) => `- ${b}`).join('\n')}` : ''}

Each bullet starts with a strong action verb and stays under 30 words. Use only what the answers say: keep their numbers exactly and never add new ones. Fewer good bullets are better than padded ones.

JSON shape: {"bullets": [{"text": "...", "question": "optional question that would make it stronger"}], "skills": ["tools or skills they actually named"]}`,
  }),

  interview: (i) => ({
    system: RULES,
    prompt: `Prepare this person for a job interview. Write the 8 questions this employer is most likely to ask, from the job advert, mixing role-specific, behavioural and general questions. For each, say briefly why it may be asked and give 2 to 4 short talking points drawn only from the person's facts. If their facts do not cover something the job needs, say so honestly and suggest how to answer truthfully.

Target job: ${i.job.title} at ${i.job.company}
Job description:
${i.job.description}

Person's facts:
${i.facts}

JSON shape: {"questions": [{"question": "...", "why": "...", "points": ["..."]}]}`,
  }),

  draft: (i) => ({
    system: RULES,
    prompt: `A person answered short intake questions to draft their first resume. Turn their answers into a complete first draft using ONLY what they stated. Extract contact details exactly as given; leave fields empty rather than guessing. The headline is the role they said they are aiming for. The summary is 40-70 words, no first person. Experience bullets start with strong action verbs, stay under 30 words, and keep only their numbers and facts. If they described duties but no employer or title, use the target role as the title and leave the organisation empty.
If an answer is empty or "(skipped)", treat that part as unknown.

Their answers:
${i.answers.map((a) => `Q: ${a.question}\nA: ${a.answer || '(skipped)'}`).join('\n')}

JSON shape: {"fullName": "...", "headline": "...", "email": "...", "phone": "...", "location": "...", "summary": "...", "experience": [{"title": "...", "organization": "...", "location": "...", "bullets": ["..."]}], "skills": [{"name": "...", "skills": ["..."]}], "education": [{"degree": "...", "field": "...", "school": "...", "location": "...", "grade": "..."}]}`,
  }),

  testprep: (i) => {
    const total = i.numerical + i.verbal + i.logic + i.gk + i.scenarios;
    const avoid = i.avoid.length
      ? `\nDo NOT repeat, or lightly reword, any of these questions — this person has already practised them and needs fresh ones:\n${i.avoid.map((a, n) => `${n + 1}. ${a}`).join('\n')}\n`
      : '';
    return {
      system: `You are an expert aptitude-test setter for Nigerian graduate-trainee and entry-level job screenings. You write original practice questions, never copied from real employer papers. Rules you must never break:
1. Every question has exactly ONE correct answer and three plausible but wrong options.
2. Check every calculation twice before marking an answer. Use clean numbers whose working fits in one or two short steps.
3. The explanation must show the method or reasoning that leads to the marked answer — never just restate it.
4. Vary the position of the correct answer. Mix easy questions with harder ones.
5. Reply with only one JSON object in the requested shape.`,
      prompt: `Write a ${total}-question aptitude practice paper for someone targeting: ${i.career || 'an entry-level role'} (${i.level || 'graduate trainee / entry level'}).

Exactly these sections (use these section names exactly):
- ${i.numerical} "Numerical reasoning" — percentages, ratios, averages, interest, speed/distance, sequences; give the numbers in the question.
- ${i.verbal} "Verbal reasoning" — synonyms, antonyms, analogies, or one grammar completion.
- ${i.logic} "Logic" — number/letter patterns, codes, or a short deduction where the answer truly follows.
- ${i.gk} "General knowledge" — stable facts about Nigeria or the world (capitals, currency, institutions); nothing that changes with the news.
- ${i.scenarios} "Career scenarios" — realistic situations from the first months in THIS career in a Nigerian workplace. Ask what the person should do first or which action is best. Make the wrong options things a careless beginner might do.
${avoid}
JSON shape: {"questions": [{"section": "Numerical reasoning", "prompt": "...", "options": ["...", "...", "...", "..."], "answerIndex": 0, "explanation": "..."}]} with exactly ${total} questions.`,
    };
  },
};

/** Validates an input (from the app or from the network) and builds its prompt. */
export function buildPrompt(kind: TaskKind, input: unknown): Prompt {
  const build = BUILDERS[kind] as (value: unknown) => Prompt;
  return build(INPUTS[kind].parse(input));
}
