/**
 * The master bullet bank: achievement lines worth reusing, kept across all
 * resumes. Write each bullet once — with a real action, number and result —
 * then tailor the words to each job instead of rewriting from memory.
 */
import { newId, nowIso } from '@/lib/model/ids';
import { allBullets } from '@/lib/model/query';
import type { Resume } from '@/lib/model/schema';
import type { BulletBankEntry } from '@/lib/storage/settings';
import { assessBullet } from './bullet-strength';

export const normalize = (text: string) => text.trim().toLowerCase().replace(/\s+/g, ' ');

/** Adds a bullet unless the same line (ignoring case/space) is already banked. */
export function addToBank(
  bank: BulletBankEntry[],
  text: string,
  category = '',
  tags: string[] = [],
): { bank: BulletBankEntry[]; added: boolean; entry?: BulletBankEntry } {
  const clean = text.trim();
  if (!clean) return { bank, added: false };
  const key = normalize(clean);
  if (bank.some((e) => normalize(e.text) === key)) return { bank, added: false };
  const entry: BulletBankEntry = {
    id: newId(),
    text: clean,
    category: category.trim(),
    tags: tags.map((t) => t.trim()).filter(Boolean),
    createdAt: nowIso(),
  };
  return { bank: [entry, ...bank], added: true, entry };
}

export function removeFromBank(bank: BulletBankEntry[], id: string): BulletBankEntry[] {
  return bank.filter((e) => e.id !== id);
}

export function bankCategories(bank: BulletBankEntry[]): string[] {
  return [...new Set(bank.map((e) => e.category.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));
}

export function searchBank(bank: BulletBankEntry[], query: string): BulletBankEntry[] {
  const q = normalize(query);
  if (!q) return bank;
  return bank.filter(
    (e) => normalize(e.text).includes(q) || normalize(e.category).includes(q) || e.tags.some((t) => normalize(t).includes(q)),
  );
}

export interface BankSuggestion {
  text: string;
  /** e.g. "Accountant · Acme Ltd" — where the bullet came from */
  context: string;
  sectionTitle: string;
}

/**
 * Strong bullets already written in your resumes but not yet banked — the
 * fastest way to fill the bank is to harvest what already works.
 */
export function suggestFromResumes(resumes: Resume[], bank: BulletBankEntry[]): BankSuggestion[] {
  const banked = new Set(bank.map((e) => normalize(e.text)));
  const seen = new Set<string>();
  const out: BankSuggestion[] = [];
  for (const resume of resumes) {
    for (const ref of allBullets(resume)) {
      const text = ref.bullet.text.trim();
      const key = normalize(text);
      if (!text || banked.has(key) || seen.has(key)) continue;
      if (assessBullet(text).level !== 'strong') continue;
      seen.add(key);
      out.push({ text, context: ref.context || resume.name, sectionTitle: ref.sectionTitle });
    }
  }
  return out;
}
