import { describe, expect, it } from 'vitest';
import { improveBullet } from '@/lib/writing/rewrite';
import { organiseSkills } from '@/lib/writing/skills';

const past = (text: string) => improveBullet(text).text;
const present = (text: string) => improveBullet(text, { current: true }).text;

describe('rule-based bullet rewrite', () => {
  it.each([
    ['responsible for scanning and filing documents', 'Scanned and filed documents'],
    ['duties included cooking meals and cleaning the kitchen', 'Cooked meals and cleaned the kitchen'],
    ['tasks included washing, ironing and folding clothes', 'Washed, ironed and folded clothes'],
    ['responsible for planning and budgeting for the department', 'Planned and budgeted for the department'],
    ['my duties were receiving visitors, answering calls and filing', 'Received visitors, answered calls and filed'],
    ['I was responsible for training new staff, creating schedules, and resolving complaints.', 'Trained new staff, created schedules, and resolved complaints.'],
    ['managing accounts and preparing reports', 'Managed accounts and prepared reports'],
    ['leading a team of 5, training new hires and reviewing work', 'Led a team of 5, trained new hires and reviewed work'],
    ['Creating and maintaining 1,000 customer records', 'Created and maintained 1,000 customer records'],
    ['worked on the redesign and was responsible for testing it', 'Contributed to the redesign and tested it'],
  ])('puts every action into the same tense: %s', (input, expected) => {
    expect(past(input)).toBe(expected);
  });

  it('uses the present tense for a current role', () => {
    expect(present('managing the team and reporting to the director')).toBe('Manage the team and report to the director');
    expect(present('helped with the scanning of documents and was in charge of paying suppliers')).toBe('Support the scanning of documents and pay suppliers');
  });

  // Turning these into verbs would make nonsense of them.
  it.each([
    ['responsible for training and mentoring of new staff', 'Managed training and mentoring of new staff'],
    ['in charge of the opening and closing of the shop', 'Handled the opening and closing of the shop'],
    ['responsible for planning, scheduling and coordination of events', 'Handled planning, scheduling and coordination of events'],
    ['responsible for accounting and reporting', 'Handled accounting and reporting'],
    ['responsible for developing training and onboarding programmes', 'Developed training and onboarding programmes'],
    ['managing sales and marketing', 'Managed sales and marketing'],
    ['training materials for new hires', 'Training materials for new hires'],
    ['engineering manager for the payments product', 'Engineering manager for the payments product'],
    ['washing machine repairs for households', 'Washing machine repairs for households'],
  ])('leaves names of things alone: %s', (input, expected) => {
    expect(past(input)).toBe(expected);
  });

  it('never adds figures, and asks for them instead', () => {
    const result = improveBullet('responsible for handling customer complaints');
    expect(result.text).not.toMatch(/\d/);
    expect(result.questions.length).toBeGreaterThan(0);
  });
});

describe('organising skills', () => {
  const groups = (skills: string[]) => organiseSkills(skills).map((g) => [g.name, g.skills]);

  it('spells known skills properly without renaming the user’s wording', () => {
    const all = organiseSkills(['reactjs', 'node.js', 'JS', 'powerbi', 'ms excel', 'ms word', 'advanced excel', 'customer care']).flatMap((g) => g.skills);
    expect(all).toEqual(expect.arrayContaining(['React', 'Node.js', 'JavaScript', 'Power BI', 'MS Excel', 'MS Word', 'Customer care']));
    // "advanced excel" is Excel again, so it is not listed twice.
    expect(all.filter((s) => /excel/i.test(s))).toEqual(['MS Excel']);
  });

  it('keeps a single “Other” group, at the end', () => {
    const result = groups(['Juggling', 'Beadwork', 'Excel', 'Power BI', 'React', 'Node.js', 'Zendesk', 'Slack', 'Reconciliation', 'First aid']);
    const names = result.map(([name]) => name);
    expect(names.filter((n) => n === 'Other')).toHaveLength(1);
    expect(names.at(-1)).toBe('Other');
    expect(result.at(-1)![1]).toEqual(['Juggling', 'Beadwork', 'Reconciliation', 'First aid']);
  });
});
