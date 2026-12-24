import { describe, expect, it } from 'vitest';
import { figureChanges, provenanceNote } from '@/lib/writing/provenance';

describe('AI provenance guard', () => {
  it('passes rewordings that keep the same figures', () => {
    const before = 'Reduced report time from 3 days to 4 hours for 12 branches';
    const after = 'Cut report preparation from three days to 4 hours across 12 branches';
    // word-numbers are not figures the guard tracks; digits line up except "3"
    const changes = figureChanges(before, after);
    expect(changes.added).toEqual([]);
    expect(provenanceNote('Saved 40% on costs', 'Cut costs by 40%')).toBeNull();
  });

  it('flags figures the suggestion invents', () => {
    const note = provenanceNote('Improved team reporting', 'Improved reporting, cutting costs by 40%');
    expect(note).toMatch(/Adds new figure.*40%/);
    expect(figureChanges('Helped customers', 'Helped 200 customers weekly').added).toEqual(['200']);
  });

  it('flags currencies and repeated new figures once', () => {
    expect(figureChanges('Grew sales', 'Grew sales by ₦2 million, then ₦2 million more').added).toEqual(['₦2']);
    expect(figureChanges('Saved money', 'Saved 15% in the first quarter and 15% in the second').added).toEqual(['15%']);
  });

  it('notes figures a suggestion silently drops', () => {
    const changes = figureChanges('Trained 12 staff and answered 40 queries daily', 'Trained staff and answered queries');
    expect(changes.removed).toEqual(expect.arrayContaining(['12', '40']));
    expect(provenanceNote('Trained 12 staff', 'Trained the whole team')).toMatch(/removes figure/);
  });

  it('treats a repeated figure as new only beyond the original count', () => {
    expect(figureChanges('Grew 40% year on year', 'Grew 40% this year and 40% last year').added).toEqual(['40%']);
    expect(figureChanges('Grew 40% in 2024 and 40% in 2025', 'Grew 40% twice over').added).toEqual([]);
  });
});
