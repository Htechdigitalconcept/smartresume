import { describe, expect, it } from 'vitest';
import { extractJob, htmlToText, jobFromJsonLd } from '@/lib/jobs/extract';
import { validateJobUrl } from '@/lib/jobs/fetch';

const jsonLdPage = `
<html><head><title>Accounts Officer at Acme | JobBoard</title>
<script type="application/ld+json">
{"@context":"https://schema.org","@type":"JobPosting","title":"Accounts Officer",
"hiringOrganization":{"@type":"Organization","name":"Acme Nigeria Ltd"},
"description":"<p>We need an <b>Accounts Officer</b> with 3 years of Sage experience.</p><p>.gradle not needed</p>"}
</script></head><body><nav>Menu Home Jobs</nav><h1>Accounts Officer</h1></body></html>`;

const plainPage = `
<html><head><title>Barista — Café Lumi</title><style>.x{}</style></head>
<body><header>Site header</header>
<script>track()</script>
<h1>Barista</h1><p>Making coffee &amp; keeping customers happy.</p>
<ul><li>One year of experience</li><li>Weekend shifts</li></ul>
<footer>Copyright</footer></body></html>`;

describe('job page extraction', () => {
  it('prefers structured JobPosting JSON-LD over page text', () => {
    const job = jobFromJsonLd(jsonLdPage);
    expect(job).toMatchObject({ title: 'Accounts Officer', company: 'Acme Nigeria Ltd' });
    expect(job?.text).toContain('Accounts Officer');
    expect(job?.text).not.toContain('<p>');
  });

  it('extracts the schema job from a full page', () => {
    expect(extractJob(jsonLdPage).title).toBe('Accounts Officer');
  });

  it('falls back to readable text without nav, scripts or styles', () => {
    const job = extractJob(plainPage);
    expect(job.title).toBe('Barista');
    expect(job.text).toContain('Making coffee & keeping customers happy.');
    expect(job.text).toContain('Weekend shifts');
    expect(job.text).not.toContain('track()');
    expect(job.text).not.toContain('Copyright');
  });

  it('htmlToText keeps line structure', () => {
    const text = htmlToText('<p>First</p><p>Second</p>');
    expect(text).toBe('First\nSecond');
  });

  it('validateJobUrl rejects private and non-http targets', () => {
    expect(() => validateJobUrl('http://localhost:5173/admin')).toThrow(/private network/);
    expect(() => validateJobUrl('http://192.168.1.20/job')).toThrow(/private network/);
    expect(() => validateJobUrl('http://127.0.0.1/job')).toThrow(/private network/);
    expect(() => validateJobUrl('ftp://example.com/job')).toThrow(/http/);
    expect(() => validateJobUrl('not a url')).toThrow(/web address/);
    expect(validateJobUrl('https://example.com/jobs/1').hostname).toBe('example.com');
  });
});
