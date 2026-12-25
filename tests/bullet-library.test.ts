import { describe, expect, it } from 'vitest';
import { EXAMPLES } from '@/lib/examples/library';
import {
  buildBulletLibrary,
  bulletLibraryCategories,
  filterBulletLibrary,
} from '@/lib/writing/bullet-library';

const LIBRARY = buildBulletLibrary();

describe('bullet library data', () => {
  it('flattens every example bullet exactly once', () => {
    const expected = EXAMPLES.reduce(
      (n, e) => n + e.experience.reduce((m, job) => m + job.bullets.length, 0),
      0,
    );
    expect(LIBRARY.length).toBe(expected);
    expect(LIBRARY.length).toBeGreaterThanOrEqual(160);
    expect(new Set(LIBRARY.map((e) => e.id)).size).toBe(LIBRARY.length);
    for (const entry of LIBRARY) {
      expect(entry.text.length).toBeGreaterThan(30);
      expect(entry.role).not.toBe('');
      expect(entry.exampleId).toBe(entry.id.split(':')[0]);
    }
  });

  it('carries role, category and job context per bullet', () => {
    const accountant = LIBRARY.filter((e) => e.exampleId === 'accountant');
    expect(accountant).toHaveLength(4);
    expect(accountant[0]).toMatchObject({ role: 'Accountant', category: 'Finance', jobTitle: 'Accounts Officer' });
    expect(accountant[0]!.text).toContain('Reconciled 200+ supplier accounts');
  });

  it('category counts sum to the library size', () => {
    const categories = bulletLibraryCategories(LIBRARY);
    expect(categories.reduce((n, c) => n + c.count, 0)).toBe(LIBRARY.length);
    expect(categories.find((c) => c.name === 'Web3')?.count).toBe(20);
    const names = categories.map((c) => c.name);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
  });
});

describe('bullet library search', () => {
  it('matches every search word across text, role, category and job title', () => {
    const foundry = filterBulletLibrary(LIBRARY, { query: 'foundry' });
    expect(foundry.length).toBeGreaterThanOrEqual(1);
    expect(foundry.some((e) => e.exampleId === 'web3-smart-contract-developer')).toBe(true);

    const multi = filterBulletLibrary(LIBRARY, { query: 'foundry test suites' });
    expect(multi).toHaveLength(1);
    expect(multi[0]!.exampleId).toBe('web3-smart-contract-developer');

    expect(filterBulletLibrary(LIBRARY, { query: 'zzz-no-match' })).toHaveLength(0);
  });

  it('narrows by category and combines with the query', () => {
    expect(filterBulletLibrary(LIBRARY, { category: 'Web3' })).toHaveLength(20);
    expect(filterBulletLibrary(LIBRARY, { query: 'discord', category: 'Web3' })).toHaveLength(1);
    expect(filterBulletLibrary(LIBRARY, { query: 'discord', category: 'Finance' })).toHaveLength(0);
    expect(filterBulletLibrary(LIBRARY)).toHaveLength(LIBRARY.length);
  });
});
