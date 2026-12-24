import { describe, expect, it } from 'vitest';
import { assessBullet, summarizeBullets } from '@/lib/writing/bullet-strength';

describe('bullet strength', () => {
  it('calls a verb + number + outcome bullet strong', () => {
    const a = assessBullet('Reduced report preparation time from 3 days to 4 hours by automating reconciliations');
    expect(a).toMatchObject({ level: 'strong', hasActionVerb: true, hasMetric: true, hasOutcome: true });
    expect(a.issues).toEqual([]);
  });

  it('flags duty-phrase openers as weak, whatever follows', () => {
    const a = assessBullet('Responsible for filing 200 documents every week');
    expect(a.level).toBe('weak');
    expect(a.hasActionVerb).toBe(false);
    expect(a.hint).toMatch(/duty phrase/);
  });

  it('asks for a number when the verb and outcome are there', () => {
    const a = assessBullet('Automated the monthly reconciliations, saving the finance team several hours');
    expect(a.level).toBe('developing');
    expect(a.hint).toMatch(/number/);
  });

  it('recognises currency and word numbers as metrics', () => {
    expect(assessBullet('Grew sales by ₦2 million in one quarter').hasMetric).toBe(true);
    expect(assessBullet('Trained twelve new staff members').hasMetric).toBe(true);
  });

  it('treats empty text as empty, not weak', () => {
    expect(assessBullet('  ').level).toBe('empty');
    expect(assessBullet('').hint).toBeUndefined();
  });

  it('summarises a list for the editor header', () => {
    const s = summarizeBullets([
      'Reduced costs by 20% by renegotiating supplier contracts',
      'Responsible for answering phones',
      '',
      'Built a dashboard used by 40 staff every day',
    ]);
    expect(s.total).toBe(3);
    expect(s.strong + s.developing + s.weak).toBe(3);
    expect(s.label).toContain('strong');
  });
});
