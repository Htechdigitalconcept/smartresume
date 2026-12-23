/**
 * Interview questions without AI: the ones employers usually ask, plus the advert's
 * skills, each with talking points taken from the resume.
 */
import { matchResume } from '@/lib/ats/match';
import { allSkills, experienceItems, experienceMonths, summaryText } from '@/lib/model/query';
import type { InterviewQuestion, JobPosting, Resume } from '@/lib/model/schema';
import { plural } from '@/lib/utils';

export function commonQuestions(resume: Resume, job: Pick<JobPosting, 'title' | 'company' | 'description'>): InterviewQuestion[] {
  const match = matchResume(resume, job);
  const company = job.company.trim() || 'the company';
  const role = job.title.trim() || 'this role';
  const roles = experienceItems(resume);
  const bullets = roles.flatMap((r) => r.bullets.map((b) => b.text.trim())).filter(Boolean);
  const measured = bullets.filter((b) => /\d/.test(b));
  const examples = (measured.length ? measured : bullets).slice(0, 3);
  const about = (term: string) => bullets.filter((b) => b.toLowerCase().includes(term.toLowerCase())).slice(0, 2);
  const skills = match.matched.filter((k) => k.kind === 'skill').map((k) => k.term);
  const gaps = match.missing.filter((k) => k.kind === 'skill' && !k.optional).map((k) => k.term);

  const years = Math.floor(experienceMonths(resume) / 12);
  const latest = roles[0];
  const questions: InterviewQuestion[] = [
    {
      question: 'Tell me about yourself.',
      why: 'Most interviews start here.',
      points: [
        [resume.profile.headline, years ? `${plural(years, 'year')} of experience` : ''].filter(Boolean).join(', ') || summaryText(resume),
        latest ? `Now or most recently: ${[latest.title, latest.organization].filter(Boolean).join(' at ')}` : '',
        examples[0] ?? '',
      ],
    },
    {
      question: `Why do you want to be ${/^[aeiou]/i.test(role) ? 'an' : 'a'} ${role} at ${company}?`,
      why: 'They want to hear that you chose them, not just any job.',
      points: [
        `One specific thing about ${company} you found out yourself`,
        skills.length ? `How it uses what you already do: ${skills.slice(0, 3).join(', ')}` : 'What you want to learn or do more of',
      ],
    },
    {
      question: 'Tell me about something you achieved that you’re proud of.',
      why: 'Past results suggest future ones.',
      points: [...examples, 'Say what the situation was, what you did, and what happened'],
    },
    {
      question: 'Describe a problem or difficult person you dealt with.',
      why: 'To see how you behave under pressure.',
      points: [
        ...bullets.filter((b) => /complain|resolv|problem|issue|fix|reduc|conflict|recover/i.test(b)).slice(0, 2),
        'Pick one real example and finish with how it turned out',
      ],
    },
    ...skills.slice(0, 2).map((skill) => ({
      question: `How have you used ${skill}?`,
      why: 'The advert asks for it and your resume shows it.',
      points: [...about(skill), `A specific task where you used ${skill}, and the result`],
    })),
    ...gaps.slice(0, 2).map((skill) => ({
      question: `This job needs ${skill}. How would you handle that?`,
      why: 'The advert asks for it and your resume doesn’t show it.',
      points: [
        `If you have used ${skill}, say where. If not, say so plainly`,
        'Give an example of something similar you learnt quickly',
      ],
    })),
    {
      question: 'What are your strengths?',
      why: 'Choose ones this job needs, and back each with an example.',
      points: [(skills.length ? skills : allSkills(resume)).slice(0, 4).join(', '), examples[1] ?? ''],
    },
    {
      question: 'Do you have any questions for us?',
      why: 'Having none can look like a lack of interest.',
      points: [`What would success as ${role} look like after six months?`, 'Who would I work with day to day?', 'What are the next steps?'],
    },
  ];
  return questions.map((q) => ({ ...q, points: [...new Set(q.points.filter(Boolean))] }));
}
