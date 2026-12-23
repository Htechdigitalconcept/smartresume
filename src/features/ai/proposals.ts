/** Builds writing proposals with either the configured AI provider or the built-in rules. */
import { extractKeywords } from '@/lib/ats/keywords';
import { relevance } from '@/lib/ats/tailor';
import { factCheck, newNumbers, newTerms, type FactCheck } from '@/lib/ai/guard';
import { bulletsTask, resumeFacts, runTask, skillsTask, summaryTask } from '@/lib/ai/tasks';
import type { ActiveProvider } from '@/lib/ai/settings';
import { allSkills, resumeToPlainText } from '@/lib/model/query';
import { newId } from '@/lib/model/ids';
import type { JobPosting, Resume, SkillGroup } from '@/lib/model/schema';
import { improveBullet, metricQuestions } from '@/lib/writing/rewrite';
import { organiseSkills, skillsAlreadyListed, suggestSkills, type SkillSuggestion } from '@/lib/writing/skills';
import { buildSummaries } from '@/lib/writing/summary';
import type { AssistantRequest } from '@/features/editor/actions';
import type { WritingRequest } from './assistant-dialog';

export interface SummaryOption {
  text: string;
  check: FactCheck | null;
}

export interface BulletRow {
  id: string;
  original: string;
  text: string;
  changes: string[];
  questions: string[];
  check: FactCheck | null;
}

export type Proposal =
  | { kind: 'summary'; current: string; options: SummaryOption[] }
  | { kind: 'bullets'; rows: BulletRow[] }
  | { kind: 'skills'; groups: SkillGroup[]; suggestions: SkillSuggestion[] };

export function targetItem(resume: Resume, request: Extract<AssistantRequest, { kind: 'bullets' }>) {
  const section = resume.sections.find((s) => s.id === request.sectionId);
  if (!section || section.type === 'summary') return null;
  const item = (section.items as { id: string }[]).find((i) => i.id === request.itemId);
  if (!item || !('bullets' in item)) return null;
  const record = item as unknown as { title?: string; name?: string; organization?: string; role?: string; current?: boolean; bullets: { id: string; text: string }[] };
  return {
    title: record.title ?? record.role ?? record.name ?? section.title,
    organization: record.organization ?? record.name ?? '',
    current: Boolean(record.current),
    bullets: record.bullets.filter((b) => b.text.trim() && (!request.bulletId || b.id === request.bulletId)),
  };
}

function relevanceTo(job: JobPosting) {
  const keywords = extractKeywords(job.description, job.title);
  return (text: string) => relevance(text, keywords);
}

export async function buildProposal(
  resume: Resume,
  request: WritingRequest,
  active: ActiveProvider | null,
  job: JobPosting | null,
  signal?: AbortSignal,
): Promise<Proposal> {
  // Not the target role: aiming for a job title isn't the same as having held it.
  const facts = active ? `${resumeFacts(resume, 20000)}\n${resumeToPlainText(resume)}\n${resume.target.industry}` : '';

  if (request.kind === 'summary') {
    const section = resume.sections.find((s) => s.id === request.sectionId);
    const current = section?.type === 'summary' ? section.content : '';
    if (!active) {
      const options = buildSummaries(resume, job ? relevanceTo(job) : undefined).map((text) => ({ text, check: null }));
      if (!options.length) throw new Error('Add your job title, some experience and a few skills first, then try again.');
      return { kind: 'summary', current, options };
    }
    const { data } = await runTask(active, summaryTask(resume, { job }), signal);
    return { kind: 'summary', current, options: data.summaries.map((text) => ({ text, check: factCheck(facts, text) })) };
  }

  if (request.kind === 'bullets') {
    const item = targetItem(resume, request);
    if (!item?.bullets.length) throw new Error('Write at least one bullet point first.');
    if (!active) {
      return {
        kind: 'bullets',
        rows: item.bullets.map((b) => {
          const s = improveBullet(b.text, { current: item.current });
          return { id: b.id, original: b.text, text: s.text, changes: s.changes, questions: s.questions, check: null };
        }),
      };
    }
    const task = bulletsTask({
      bullets: item.bullets.map((b) => b.text),
      title: item.title,
      organization: item.organization,
      current: item.current,
      industry: resume.target.industry,
      level: resume.target.level,
      job,
    });
    const { data } = await runTask(active, task, signal);
    return {
      kind: 'bullets',
      rows: item.bullets.map((b, i) => {
        const suggestion = data.bullets[i]!;
        // Figures must come from this bullet; tools and names from anywhere in the resume.
        const check = { newNumbers: newNumbers(b.text, suggestion.improved), newTerms: newTerms(facts, suggestion.improved) };
        const questions = suggestion.question?.trim() ? [suggestion.question.trim()] : metricQuestions(suggestion.improved).slice(0, 1);
        return { id: b.id, original: b.text, text: suggestion.improved, changes: [], questions, check };
      }),
    };
  }

  const listed = allSkills(resume);
  if (!active) {
    return { kind: 'skills', groups: organiseSkills(listed), suggestions: suggestSkills(resume) };
  }
  const { data } = await runTask(active, skillsTask(resume, job), signal);
  // Only skills the user already listed may be placed in groups; everything else is a suggestion.
  const known = new Set(listed.map((s) => s.toLowerCase()));
  const used = new Set<string>();
  const groups = data.groups
    .map((g) => ({
      id: newId(),
      name: g.name,
      skills: g.skills.filter((s) => {
        const key = s.toLowerCase();
        if (used.has(key) || !(known.has(key) || skillsAlreadyListed(resume, s))) return false;
        used.add(key);
        return true;
      }),
    }))
    .filter((g) => g.skills.length);
  const missing = listed.filter((s) => !used.has(s.toLowerCase()));
  if (missing.length) groups.push({ id: newId(), name: 'Other', skills: missing });
  const evidence = resumeToPlainText(resume).toLowerCase();
  const suggestions = data.suggestions.filter((s) => !skillsAlreadyListed(resume, s.skill) && evidence.includes(s.skill.toLowerCase().split(' ')[0]!));
  return { kind: 'skills', groups, suggestions };
}
