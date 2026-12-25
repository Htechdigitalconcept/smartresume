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

  it('rejects payloads whose decoded shape is not a resume', async () => {
    const wrongSections = btoa(JSON.stringify({ id: 'x', name: 'CV', sections: 'nope', profile: {} }));
    expect(await decodeResumeLink('r.' + wrongSections)).toBeNull();
  });

  it('refuses structurally absurd resumes (section flood)', async () => {
    const flooded = {
      ...resume,
      sections: Array.from({ length: 150 }, (_, i) => ({ ...resume.sections[0], id: `s${i}` })),
    };
    const payload = 'r.' + btoa(JSON.stringify(flooded)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
    expect(await decodeResumeLink(payload)).toBeNull();
  });

  it('refuses a gzip bomb instead of expanding it without bound', async () => {
    const stream = new CompressionStream('gzip');
    const writer = stream.writable.getWriter();
    void writer.write(new TextEncoder().encode('a'.repeat(3_000_000)));
    void writer.close();
    const compressed = new Uint8Array(await new Response(stream.readable).arrayBuffer());
    let binary = '';
    for (let i = 0; i < compressed.length; i += 0x8000) binary += String.fromCharCode(...compressed.subarray(i, i + 0x8000));
    const payload = 'z.' + btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
    expect(payload.length).toBeLessThan(120_000);
    expect(await decodeResumeLink(payload)).toBeNull();
  });
});
