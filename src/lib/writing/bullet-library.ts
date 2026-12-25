/**
 * The bullet library: every achievement bullet from the example resumes, flattened
 * into one browsable/copiable list. The examples already teach the form (action
 * verb + number + outcome); this makes those lines reusable on their own — copy
 * one, save it to your Bullet Bank, then bend it to your own real figures.
 */
import { EXAMPLES, type ExampleResume } from '@/lib/examples/library';

export interface BulletLibraryEntry {
  /** Stable across builds: `<exampleId>:<experience index>:<bullet index>`. */
  id: string;
  text: string;
  /** e.g. "Accountant" */
  role: string;
  /** e.g. "Finance" */
  category: string;
  /** The job title the bullet sits under in its example, e.g. "Accounts Officer". */
  jobTitle: string;
  exampleId: string;
}

export function buildBulletLibrary(examples: ExampleResume[] = EXAMPLES): BulletLibraryEntry[] {
  const entries: BulletLibraryEntry[] = [];
  for (const example of examples) {
    example.experience.forEach((job, jobIndex) => {
      job.bullets.forEach((text, bulletIndex) => {
        entries.push({
          id: `${example.id}:${jobIndex}:${bulletIndex}`,
          text,
          role: example.role,
          category: example.category,
          jobTitle: job.title,
          exampleId: example.id,
        });
      });
    });
  }
  return entries;
}

/** Category names with bullet counts, alphabetical — drives the filter chips. */
export function bulletLibraryCategories(entries: BulletLibraryEntry[]): { name: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const entry of entries) counts.set(entry.category, (counts.get(entry.category) ?? 0) + 1);
  return [...counts.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Smart search for the library: every search word must match somewhere in the
 * bullet text, role, category or job title (so "solidity foundry" works).
 * Category "All" means no category filter. Library order is preserved.
 */
export function filterBulletLibrary(
  entries: BulletLibraryEntry[],
  { query = '', category = 'All' }: { query?: string; category?: string } = {},
): BulletLibraryEntry[] {
  const tokens = query.toLowerCase().split(/\s+/).filter(Boolean);
  return entries.filter((entry) => {
    if (category !== 'All' && entry.category !== category) return false;
    if (!tokens.length) return true;
    const haystack = `${entry.text} ${entry.role} ${entry.category} ${entry.jobTitle}`.toLowerCase();
    return tokens.every((token) => haystack.includes(token));
  });
}
