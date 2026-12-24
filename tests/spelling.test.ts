import { describe, expect, it } from 'vitest';
import { wordsToCheck } from '@/lib/writing/spelling';

describe('wordsToCheck casing', () => {
  it('keeps sentence-start capitals so proper nouns can pass the dictionary', () => {
    const words = wordsToCheck(['Japanese clients improved. Tokyo office grew.'], []);
    expect(words).toContain('Japanese');
    expect(words).toContain('Tokyo');
    expect(words).not.toContain('japanese');
    expect(words).not.toContain('tokyo');
  });

  it('keeps lowercase mid-sentence words lowercase', () => {
    const words = wordsToCheck(['We hired japanese translators in tokyo.'], []);
    expect(words).toContain('japanese');
    expect(words).toContain('tokyo');
  });

  it('still skips capitalised mid-sentence words', () => {
    const words = wordsToCheck(['Managed the team in London.'], []);
    expect(words).toContain('Managed');
    expect(words).not.toContain('London');
  });
});
