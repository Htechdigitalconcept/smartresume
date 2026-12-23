/**
 * The achievement coach's questions, and what it can do without AI: tidy the person's
 * own sentences. Nothing is ever added to what they said.
 */
import { improveBullet } from './rewrite';
import { identifyVerb } from './verbs';

export type CoachQuestionId = 'daily' | 'change' | 'numbers' | 'tools' | 'praise';

export interface CoachQuestion {
  id: CoachQuestionId;
  question: string;
  placeholder: string;
}

export interface CoachReply {
  id: CoachQuestionId | 'follow-up';
  question: string;
  answer: string;
}

export function coachQuestions(current: boolean): CoachQuestion[] {
  return [
    {
      id: 'daily',
      question: `What ${current ? 'do' : 'did'} you do day to day? Say it the way you’d tell a friend.`,
      placeholder: 'e.g. I attend to customers, sort out their complaints and record the day’s sales',
    },
    {
      id: 'change',
      question: 'Did you fix, improve or start anything? What changed because of it?',
      placeholder: 'e.g. We kept running out of stock, so I started a weekly count',
    },
    {
      id: 'numbers',
      question: 'Any numbers you’re sure of? Customers a day, money handled, team size, time saved…',
      placeholder: 'e.g. About 40 customers a day',
    },
    {
      id: 'tools',
      question: `Which tools, software or equipment ${current ? 'do' : 'did'} you use?`,
      placeholder: 'e.g. POS machine, Excel, WhatsApp Business',
    },
    {
      id: 'praise',
      question: 'Has anyone praised, rewarded or promoted you for this work? What for?',
      placeholder: 'e.g. Best staff of the month in March',
    },
  ];
}

const sentences = (text: string) =>
  text
    .split(/(?<=[.!?])\s+|\n+|;/)
    .map((s) => s.trim().replace(/[.!?]+$/, ''))
    .filter((s) => s.split(/\s+/).length >= 3);

/** Without AI: each of their sentences that describes an action, tidied into a bullet. */
export function ruleBullets(replies: CoachReply[], current: boolean): string[] {
  const out = new Map<string, string>();
  for (const reply of replies) {
    if (reply.id === 'tools') continue;
    for (const sentence of sentences(reply.answer)) {
      const { text } = improveBullet(sentence, { current });
      if (!identifyVerb(text.split(' ')[0]!)) continue;
      out.set(text.toLowerCase(), text);
    }
  }
  return [...out.values()];
}

/** Tools they listed, one per item, for the skills section. */
export function namedTools(replies: CoachReply[]): string[] {
  const answer = replies.find((r) => r.id === 'tools')?.answer ?? '';
  const items = answer
    .split(/[,;\n]+|\s+and\s+|\s+&\s+/i)
    .map((s) => s.trim().replace(/^(i\s+use[d]?|we\s+use[d]?|the|a|an|and)\s+/i, '').replace(/[.!?]+$/, ''))
    .filter((s) => s.length > 1 && s.split(/\s+/).length <= 4);
  return [...new Set(items)];
}
