import { afterEach, describe, expect, it, vi } from 'vitest';
import { decodeEntities, extractJob, htmlToText, jobFromJsonLd } from '@/lib/jobs/extract';
import { fetchJobPage, isPrivateHost, validateJobUrl } from '@/lib/jobs/fetch';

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

  it('survives hostile pages that used to exhaust the CPU or crash', () => {
    // Unclosed-tag floods were quadratic in the old regex stripper
    // (52s / 109s measured on ~1.6MB pages). Completing at all is the assertion.
    expect(extractJob('<script>'.repeat(100_000) + '<p>hello</p>').text).toBe('');
    expect(extractJob('<!--'.repeat(100_000) + '<p>hello</p>').text).toBe('');
    expect(extractJob('<script type="application/ld+json">'.repeat(20_000)).text).toBe('');
    // Out-of-range numeric entities used to throw RangeError from fromCodePoint.
    expect(decodeEntities('a &#x110000; &#999999999; b')).toContain('a ');
    // Deeply nested JSON-LD used to overflow the stack in the collector.
    let deep = '{"@type":"Thing","name":"x"}';
    for (let i = 0; i < 5000; i++) deep = `[${deep}]`;
    expect(() => extractJob(`<script type="application/ld+json">${deep}</script><p>${'word '.repeat(30)}</p>`)).not.toThrow();
  });

  it('validateJobUrl rejects private and non-http targets', () => {
    expect(() => validateJobUrl('http://localhost:5173/admin')).toThrow(/private network/);
    expect(() => validateJobUrl('http://192.168.1.20/job')).toThrow(/private network/);
    expect(() => validateJobUrl('http://127.0.0.1/job')).toThrow(/private network/);
    expect(() => validateJobUrl('ftp://example.com/job')).toThrow(/http/);
    expect(() => validateJobUrl('not a url')).toThrow(/web address/);
    expect(validateJobUrl('https://example.com/jobs/1').hostname).toBe('example.com');
  });

  it('validateJobUrl rejects disguised private targets', () => {
    const disguised = [
      'http://2852039166/latest/meta-data', // 169.254.169.254 as one integer
      'http://2130706433/admin', // 127.0.0.1 as one integer
      'http://0x7f000001/admin', // hex loopback
      'http://localhost./admin', // trailing-dot localhost
      'http://[::ffff:127.0.0.1]/admin', // IPv4-mapped loopback
      'http://[::ffff:7f00:1]/admin',
      'http://[fe80::1]/admin', // link-local
      'http://[fd00::1]/admin', // unique-local
      'http://[::1]/admin',
      'http://0.0.0.0/admin',
      'http://100.64.0.1/admin', // CGNAT range
      'http://user:pass@example.com/job', // embedded credentials
    ];
    for (const url of disguised) {
      expect(() => validateJobUrl(url), url).toThrow();
    }
    expect(isPrivateHost('[64:ff9b::a9fe:a9fe]')).toBe(true); // NAT64-wrapped 169.254.169.254
    expect(isPrivateHost('8.8.8.8')).toBe(false);
    expect(isPrivateHost('example.com')).toBe(false);
  });
});

describe('fetchJobPage SSRF defences', () => {
  afterEach(() => vi.unstubAllGlobals());

  const html = `<html><head><title>Accountant — Acme</title></head><body><article><h1>Accountant</h1><p>${'We are hiring an accountant with three years of experience. '.repeat(4)}</p></article></body></html>`;

  it('refuses a redirect into a private address', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(null, { status: 302, headers: { location: 'http://169.254.169.254/latest/meta-data' } })),
    );
    await expect(fetchJobPage('https://example.com/job')).rejects.toThrow(/private network/);
  });

  it('follows a redirect to a public page and extracts the advert', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 301, headers: { location: '/jobs/2' } }))
      .mockResolvedValueOnce(new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8' } }));
    vi.stubGlobal('fetch', fetchMock);
    const job = await fetchJobPage('https://example.com/job');
    expect(job.text).toContain('accountant');
    expect(job.url).toBe('https://example.com/jobs/2');
  });

  it('aborts a body larger than the cap while streaming', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('a'.repeat(2_100_000), { headers: { 'content-type': 'text/html' } })),
    );
    await expect(fetchJobPage('https://example.com/big')).rejects.toThrow(/too large/);
  });

  it('refuses non-page content types', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { headers: { 'content-type': 'application/pdf' } })));
    await expect(fetchJobPage('https://example.com/cv.pdf')).rejects.toThrow(/does not look like a web page/);
  });
});
