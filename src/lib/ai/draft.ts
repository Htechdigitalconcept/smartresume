/**
 * Conversation-to-resume drafting: the intake questions, the draft shape the
 * AI (and the rule-based fallback) both produce, and turning a draft into a
 * real resume. Pure — no DOM, no network — so both paths share one type.
 */
import { z } from 'zod';
import { bullet, createItem, createResume } from '@/lib/model/factory';
import type { Resume, TemplateId } from '@/lib/model/schema';
import { designForTemplate } from '@/lib/templates/registry';

export interface DraftQuestion {
  id: string;
  question: string;
  hint?: string;
  placeholder?: string;
}

/** The guided intake. Short, spoken-friendly, every one skippable. */
export const DRAFT_QUESTIONS: DraftQuestion[] = [
  { id: 'name', question: "Let's start with the basics — what's your full name?", placeholder: 'e.g. Adaeze Obi' },
  { id: 'target', question: 'What job or role are you aiming for?', placeholder: 'e.g. Accountant' },
  {
    id: 'contact',
    question: 'How can employers reach you? An email, phone number and city are perfect.',
    hint: 'Say or type them however is easiest — anything you skip can be added later in the editor.',
  },
  {
    id: 'job',
    question: 'Tell me about your most recent job — the title, where you worked, and what you did day to day.',
    placeholder: 'e.g. Sales associate at a phone shop in Ikeja. I restocked shelves, attended to customers, and handled the POS each evening.',
  },
  {
    id: 'achievements',
    question: 'What results are you proudest of there? Numbers help — customers served, money handled, time saved, anything you can measure.',
    hint: 'Skipping is fine — you can add numbers in the editor later.',
  },
  { id: 'skills', question: 'What skills or tools do you use well? Just list them in your own words.', placeholder: 'e.g. Excel, POS machines, customer care, typing 50 wpm' },
  { id: 'education', question: 'And your education — school, course or degree, and the year if you remember.', placeholder: 'e.g. University of Lagos, BSc Mass Communication, 2022' },
];

export type DraftAnswers = Record<string, string>;

/** Q/A pairs (with the question text) in intake order — what the AI prompt sends. */
export function answeredPairs(answers: DraftAnswers): { question: string; answer: string }[] {
  return DRAFT_QUESTIONS.map((q) => ({ question: q.question, answer: (answers[q.id] ?? '').trim() }));
}

/** Plain-text facts block, used for the fact-check comparison. */
export function answersToFacts(pairs: { question: string; answer: string }[]): string {
  return pairs
    .filter((p) => p.answer)
    .map((p) => `${p.question}\n${p.answer}`)
    .join('\n');
}

export interface ParsedContact {
  email: string;
  phone: string;
  location: string;
}

/** Best-effort split of a free-form contact answer into email / phone / location. */
export function parseContact(text: string): ParsedContact {
  const email = text.match(/[\w.+-]+@[\w-]+\.[\w.]+/)?.[0] ?? '';
  const phoneMatch = text.match(/\+?[\d][\d\s\-()]{6,}\d/);
  const phone = phoneMatch ? phoneMatch[0].trim() : '';
  let location = text;
  if (email) location = location.replace(email, '');
  if (phone) location = location.replace(phone, '');
  location = location.replace(/[·•|;/]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
  return { email, phone, location };
}

const str = (max: number) => z.string().trim().max(max).default('');

export const draftDataSchema = z.object({
  fullName: str(120),
  headline: str(150),
  email: str(254),
  phone: str(40),
  location: str(120),
  summary: str(1200),
  experience: z
    .array(
      z.object({
        title: str(150),
        organization: str(200),
        location: str(120),
        bullets: z.array(z.string().trim().min(1).max(400)).max(12).default([]),
      }),
    )
    .max(6)
    .default([]),
  skills: z
    .array(z.object({ name: str(80), skills: z.array(z.string().trim().min(1).max(80)).max(30).default([]) }))
    .max(6)
    .default([]),
  education: z
    .array(
      z.object({
        degree: str(150),
        field: str(150),
        school: str(200),
        location: str(120),
        grade: str(80),
      }),
    )
    .max(4)
    .default([]),
});
export type DraftData = z.infer<typeof draftDataSchema>;

const firstSentences = (text: string, max: number): string[] =>
  text
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, max);

const clip = (text: string, max: number) => (text.length > max ? `${text.slice(0, max)}…` : text.trim());

/**
 * The no-AI draft: the person's own words, organized. Headlines and bullets
 * are taken verbatim (split into sentences/lines) — nothing invented.
 */
export function ruleDraft(answers: DraftAnswers): DraftData {
  const contact = parseContact(answers.contact ?? '');
  const jobText = (answers.job ?? '').trim();
  const achievements = (answers.achievements ?? '').trim();
  const [titlePart, ...orgParts] = jobText.split(/\s+at\s+/i);
  const title = (titlePart ?? '').split(/[.,]/)[0]?.trim().slice(0, 150) ?? '';
  const organization = orgParts.join(' at ').split(/[.;]/)[0]?.trim().slice(0, 200) ?? '';
  const bullets = (achievements ? firstSentences(achievements, 6) : firstSentences(jobText, 5)).map((b) =>
    clip(b, 400),
  );
  const skills = (answers.skills ?? '')
    .split(/[,;•\n]/)
    .map((s) => s.replace(/^and\s+/i, '').trim())
    .filter(Boolean)
    .slice(0, 20);
  const educationText = (answers.education ?? '').trim();
  const summarySource = achievements || jobText;
  return draftDataSchema.parse({
    fullName: (answers.name ?? '').trim(),
    headline: (answers.target ?? '').trim(),
    email: contact.email,
    phone: contact.phone,
    location: contact.location,
    summary: summarySource ? clip(firstSentences(summarySource, 2).join(' '), 1200) : '',
    experience: jobText ? [{ title, organization, location: '', bullets }] : [],
    skills: skills.length ? [{ name: 'Skills', skills }] : [],
    education: educationText ? [{ degree: '', field: '', school: clip(educationText, 200), location: '', grade: '' }] : [],
  });
}

/** Builds the editable resume from a reviewed draft. */
export function buildResumeFromDraft(draft: DraftData, templateId: TemplateId): Resume {
  const resume = createResume({
    name: draft.fullName ? `${draft.fullName} resume` : 'My resume',
    profile: {
      fullName: draft.fullName,
      headline: draft.headline,
      email: draft.email,
      phone: draft.phone,
      location: draft.location,
    },
    target: { role: draft.headline, level: '' },
    sectionTypes: ['summary', 'experience', 'skills', 'education'],
  });
  resume.design = designForTemplate(templateId, resume.design);
  for (const section of resume.sections) {
    if (section.type === 'summary') {
      section.content = draft.summary;
    } else if (section.type === 'experience') {
      section.items = draft.experience.map((job) => ({
        ...createItem('experience'),
        title: job.title,
        organization: job.organization,
        location: job.location,
        bullets: job.bullets.length ? job.bullets.map((b) => bullet(b)) : [bullet()],
      }));
    } else if (section.type === 'skills') {
      section.items = draft.skills.map((group) => ({
        ...createItem('skills'),
        name: group.name,
        skills: [...group.skills],
      }));
    } else if (section.type === 'education') {
      section.items = draft.education.map((edu) => ({
        ...createItem('education'),
        degree: edu.degree,
        field: edu.field,
        school: edu.school,
        location: edu.location,
        grade: edu.grade,
      }));
    }
  }
  return resume;
}
