import { describe, expect, it } from 'vitest';
import { alternativeGroups, containsTerm } from '@/lib/ats/keywords';
import { termPattern, testTerm } from '@/lib/ats/lexicon';

/**
 * Term patterns are cached and shared (global regexes carry lastIndex state).
 * These tests pin the safe-usage contract: repeated checks must keep giving
 * the same answers, in any order.
 */
describe('cached term patterns', () => {
  it('testTerm is repeatable at the same and different positions', () => {
    expect(testTerm('excel', 'i use excel daily')).toBe(true);
    expect(testTerm('excel', 'i use excel daily')).toBe(true);
    expect(testTerm('excel', 'excel excel excel')).toBe(true);
    expect(testTerm('excel', 'i use word daily')).toBe(false);
    expect(testTerm('excel', 'i use excel daily')).toBe(true);
  });

  it('returns the same cached pattern instance per term', () => {
    expect(termPattern('PostgreSQL')).toBe(termPattern('postgresql'));
    expect(termPattern('excel')).not.toBe(termPattern('word'));
  });

  it('containsTerm stays consistent across repeated calls', () => {
    const text = 'Built dashboards in Excel and SQL for the finance team';
    for (let i = 0; i < 3; i++) {
      expect(containsTerm(text, 'Microsoft Excel')).toBe(true);
      expect(containsTerm(text, 'Kubernetes')).toBe(false);
      expect(containsTerm(text, 'SQL')).toBe(true);
    }
  });

  it('alternativeGroups is stable across repeated calls', () => {
    const jd = 'Tools: Excel, Sage or QuickBooks preferred. Reporting skills are a must.';
    const first = alternativeGroups(jd, ['Excel', 'Sage', 'QuickBooks']);
    const second = alternativeGroups(jd, ['Excel', 'Sage', 'QuickBooks']);
    expect(second).toEqual(first);
    expect(first.flat()).toEqual(expect.arrayContaining(['Excel', 'Sage', 'QuickBooks']));
  });
});
