import { describe, expect, it } from 'vitest';
import { EXAMPLES, exampleCategories, filterExamples } from '@/lib/examples/library';

describe('smart example filter', () => {
  it('matches every search word across role, category, skills and summary', () => {
    const hits = filterExamples(EXAMPLES, { query: 'solidity' }).map((e) => e.role);
    expect(hits).toContain('Smart Contract Developer');
    expect(hits).toContain('Smart Contract Auditor');

    const both = filterExamples(EXAMPLES, { query: 'solidity foundry' }).map((e) => e.id);
    expect(both).toEqual(expect.arrayContaining(['web3-smart-contract-developer', 'smart-contract-auditor']));

    expect(filterExamples(EXAMPLES, { query: 'solidity python' })).toHaveLength(0);
  });

  it('filters by category, combinable with search', () => {
    expect(filterExamples(EXAMPLES, { category: 'Web3' })).toHaveLength(5);
    expect(filterExamples(EXAMPLES, { category: 'Web3', query: 'community' }).map((e) => e.id)).toEqual([
      'web3-community-manager',
    ]);
  });

  it('sorts A-Z, by skills and by bullets', () => {
    const roles = EXAMPLES.map((e) => e.role);
    expect(filterExamples(EXAMPLES, { sort: 'az' }).map((e) => e.role)).toEqual([...roles].sort((a, b) => a.localeCompare(b)));

    const bySkills = filterExamples(EXAMPLES, { sort: 'skills' });
    for (let i = 1; i < bySkills.length; i++) {
      expect(bySkills[i - 1]!.skills.length).toBeGreaterThanOrEqual(bySkills[i]!.skills.length);
    }

    const totals = filterExamples(EXAMPLES, { sort: 'bullets' }).map((e) => e.experience.reduce((n, x) => n + x.bullets.length, 0));
    expect(totals).toEqual([...totals].sort((a, b) => b - a));
  });

  it('category counts sum to the library size', () => {
    const categories = exampleCategories(EXAMPLES);
    expect(categories.reduce((n, c) => n + c.count, 0)).toBe(EXAMPLES.length);
    expect(categories).toContainEqual({ name: 'Web3', count: 5 });
    const names = categories.map((c) => c.name);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
  });

  it('featured order is the library order', () => {
    expect(filterExamples(EXAMPLES).map((e) => e.id)).toEqual(EXAMPLES.map((e) => e.id));
  });
});
