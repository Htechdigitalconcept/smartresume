import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { EXAMPLES } from '@/lib/examples/library';
import { TEMPLATE_LIST } from '@/lib/templates/registry';

/**
 * The README and roadmap quote headline numbers (template and example
 * counts) that drifted from the data before. These assertions derive the
 * figures from the data itself, so the docs have to move with the library.
 */
const read = (path: string) => readFileSync(path, 'utf8');

describe('documented counts match the data', () => {
  it('README names the real template count', () => {
    expect(read('README.md')).toContain(`${TEMPLATE_LIST.length} templates`);
  });

  it('roadmap names the real template and example counts', () => {
    const roadmap = read('ROADMAP.md');
    expect(roadmap).toContain(`${TEMPLATE_LIST.length} ATS-safe templates`);
    expect(roadmap).toContain(`${EXAMPLES.length} full-section role CVs`);
    const bullets = EXAMPLES.reduce(
      (total, example) => total + example.experience.reduce((sum, job) => sum + (job.bullets?.length ?? 0), 0),
      0,
    );
    expect(roadmap).toContain(`${bullets} experience lines`);
  });
});
