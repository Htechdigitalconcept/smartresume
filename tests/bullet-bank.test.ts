import { describe, expect, it } from 'vitest';
import { createResume } from '@/lib/model/factory';
import type { Resume } from '@/lib/model/schema';
import { preferencesSchema, type BulletBankEntry } from '@/lib/storage/settings';
import { addToBank, bankCategories, removeFromBank, searchBank, suggestFromResumes } from '@/lib/writing/bullet-bank';

const STRONG = 'Reduced report preparation time from 3 days to 4 hours by automating reconciliations';

function entry(text: string, category = '', tags: string[] = []): BulletBankEntry {
  return { id: `e-${text.length}`, text, category, tags, createdAt: '2026-01-01T00:00:00.000Z' };
}

describe('bullet bank storage helpers', () => {
  it('adds a bullet with its category and tags, newest first', () => {
    const first = addToBank([], 'Answered phones', 'Admin');
    expect(first.added).toBe(true);
    const second = addToBank(first.bank, STRONG, 'Finance', ['Excel', ' automation ']);
    expect(second.added).toBe(true);
    expect(second.bank[0]).toMatchObject({ text: STRONG, category: 'Finance', tags: ['Excel', 'automation'] });
    expect(second.bank).toHaveLength(2);
  });

  it('refuses duplicates regardless of case and spacing, and blank text', () => {
    const once = addToBank([], STRONG);
    expect(addToBank(once.bank, `  ${STRONG.toLowerCase()} `).added).toBe(false);
    expect(addToBank(once.bank, '   ').added).toBe(false);
    expect(addToBank(once.bank, STRONG).bank).toHaveLength(1);
  });

  it('removes, searches and categorises', () => {
    const bank = [entry(STRONG, 'Finance', ['Excel']), entry('Trained six new joiners', 'Teamwork', ['training']), entry('Filed invoices weekly', 'Finance')];
    expect(removeFromBank(bank, bank[1]!.id)).toHaveLength(2);
    expect(searchBank(bank, 'excel')).toHaveLength(1);
    expect(searchBank(bank, 'TEAMWORK')).toHaveLength(1);
    expect(searchBank(bank, 'training')).toHaveLength(1);
    expect(searchBank(bank, '')).toHaveLength(3);
    expect(bankCategories(bank)).toEqual(['Finance', 'Teamwork']);
  });

  it('defaults to an empty bank for older saved preferences', () => {
    const parsed = preferencesSchema.parse({});
    expect(parsed.bulletBank).toEqual([]);
    expect(parsed.applicationAnswers).toEqual([]);
  });
});

describe('bank suggestions from existing resumes', () => {
  function resumeWithBullets(bullets: string[]): Resume {
    return createResume({
      name: 'CV',
      profile: { fullName: 'Jane Doe', headline: 'Accountant', email: 'jane@example.com' },
      sections: [
        {
          id: 'sec-exp',
          type: 'experience',
          title: 'Work Experience',
          visible: true,
          items: [
            {
              id: 'exp-1',
              title: 'Accountant',
              organization: 'Acme',
              location: 'Lagos',
              start: '2021-01',
              end: '',
              current: true,
              bullets: bullets.map((text, i) => ({ id: `b-${i}`, text })),
            },
          ],
        },
      ] as Resume['sections'],
    });
  }

  it('harvests strong bullets that are not banked yet', () => {
    const resume = resumeWithBullets([STRONG, 'Responsible for answering phones and filing']);
    const suggestions = suggestFromResumes([resume], []);
    expect(suggestions).toHaveLength(1);
    expect(suggestions[0]).toMatchObject({ text: STRONG, context: 'Accountant · Acme' });
  });

  it('stays quiet once the bullet is banked or repeated', () => {
    const resume = resumeWithBullets([STRONG, STRONG]);
    const banked = addToBank([], STRONG).bank;
    expect(suggestFromResumes([resume], banked)).toEqual([]);
    expect(suggestFromResumes([resume], [])).toHaveLength(1);
  });
});
