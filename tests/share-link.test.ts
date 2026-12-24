import { describe, expect, it } from 'vitest';
import { decodeResumeLink, encodeResumeLink } from '@/lib/share/link';
import { createResume } from '@/lib/model/factory';

describe('shareable resume links', () => {
  const resume = createResume({
    name: 'Jane Doe CV',
    profile: { fullName: 'Jane Doe', headline: 'Accountant', email: 'jane@example.com' },
  });

  it('round-trips a resume through a link', async () => {
    const link = await encodeResumeLink(resume, 'https://smartcvs.vercel.app');
    expect(link.startsWith('https://smartcvs.vercel.app/r/z.')).toBe(true);
    const payload = link.split('/r/')[1]!;
    const decoded = await decodeResumeLink(payload);
    expect(decoded?.id).toBe(resume.id);
    expect(decoded?.name).toBe('Jane Doe CV');
    expect(decoded?.profile.fullName).toBe('Jane Doe');
    expect(decoded?.sections).toHaveLength(resume.sections.length);
  });

  it('rejects tampered, truncated and foreign payloads', async () => {
    expect(await decodeResumeLink('')).toBeNull();
    expect(await decodeResumeLink('x.not-a-resume')).toBeNull();
    expect(await decodeResumeLink('z.' + 'A'.repeat(40))).toBeNull();
    expect(await decodeResumeLink('r.' + btoa('{"hello":true}'))).toBeNull();
    expect(await decodeResumeLink('r.' + btoa('not json'))).toBeNull();
  });
});
