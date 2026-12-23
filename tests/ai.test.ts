/** The browser side of the AI: what is sent, how replies are read, and the fact check. */
import { describe, expect, it, vi } from 'vitest';
import { builtinStatus, runBuiltin } from '@/lib/ai/builtin';
import { factCheck, newNumbers, newTerms } from '@/lib/ai/guard';
import { extractJson } from '@/lib/ai/json';
import { complete, type ProviderConfig } from '@/lib/ai/providers';
import { bulletsTask, letterTask, resumeFacts, runTask, summaryTask } from '@/lib/ai/tasks';
import { createJob } from '@/lib/model/factory';
import { sampleResume } from './helpers/fixtures';

const config: ProviderConfig = { apiKey: 'k', model: 'm', baseUrl: '' };
const replying = (body: unknown, init?: ResponseInit) => vi.fn<typeof fetch>(async () => Response.json(body, init));

describe('fact check', () => {
  it.each([
    ['Supervised 40 staff', 'Increased revenue by 40%', ['40%']],
    ['Worked with one of three managers', 'Cut costs by 3%', ['3%']],
    ['Worked there for 5 years', 'Managed 5 clients', ['5']],
    ['Handled a budget of 5 million', 'Handled a ₦5 million budget', ['₦5 million']],
    ['Served customers', 'Served thirty customers', ['thirty']],
    ['Grew sales', 'Grew sales 3x', ['3x']],
  ])('flags a figure that measures something else: %s → %s', (source, output, flagged) => {
    expect(newNumbers(source, output)).toEqual(flagged);
  });

  it.each([
    ['Cut costs by 40 percent', 'Reduced costs by 40%'],
    ['Cut costs by 30-40%', 'Reduced costs by 30–40%'],
    ['Budget of ₦2,500,000', 'Managed a budget of N2.5m'],
    ['Budget of 500,000 naira', 'Managed a ₦500k budget'],
    ['Took two hundred calls a day', 'Handled 200 calls a day'],
    ['Led twenty-five staff', 'Led a team of 25'],
    ['Total experience: 5 years 3 months', 'Accountant with 5+ years of experience'],
    ['Cut release time from 2 days to 2 hours', 'Reduced release time from 2 days to 2 hours'],
    ['Used by 2,000 businesses', 'Used by 2,000+ businesses, one of the largest'],
  ])('accepts the same figure written another way: %s → %s', (source, output) => {
    expect(newNumbers(source, output)).toEqual([]);
  });

  it('flags tools and names that were never mentioned', () => {
    expect(newTerms('Kept accounts in Excel', 'Kept accounts in Excel and SAP for Dangote')).toEqual(expect.arrayContaining(['SAP', 'Dangote']));
    expect(factCheck('Kept accounts in Excel', 'Kept accounts in Excel')).toEqual({ newNumbers: [], newTerms: [] });
  });
});

describe('reading replies', () => {
  it('finds the JSON among prose and code fences', () => {
    expect(extractJson('Sure!\n```json\n{"a": [1, 2,], "b": {"c": "}"},}\n```\nHope that helps {x}')).toEqual({ a: [1, 2], b: { c: '}' } });
  });
  it('leaves commas and quotes inside text alone', () => {
    const value = { a: 'Lists (a, b, ] and {c, }) said "hi, }"', b: 'back\\slash' };
    expect(extractJson(JSON.stringify(value))).toEqual(value);
  });
  it('refuses half an answer', () => {
    expect(() => extractJson('{"a": [1')).toThrow();
    expect(() => extractJson('no idea')).toThrow();
  });

  it('asks once more when the reply has the wrong shape', async () => {
    const reply = (content: string) => Response.json({ choices: [{ message: { content } }] });
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(reply('{"nope": 1}')).mockResolvedValueOnce(reply('{"summaries": ["Good"]}'));
    const run = await runTask({ id: 'groq', config }, summaryTask(sampleResume()), undefined, fetcher);
    expect(run.data.summaries).toEqual(['Good']);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
});

describe('what is sent', () => {
  const resume = sampleResume();
  const { fullName, email, phone, linkedin, github } = resume.profile;

  it('leaves out names and contact details', () => {
    const tasks = [summaryTask(resume), letterTask({ resume, company: 'Acme', role: 'Engineer', manager: '', notes: '', tone: 'formal' })];
    for (const task of tasks) for (const secret of [fullName, email, phone, linkedin, github]) expect(`${task.prompt}${JSON.stringify(task.request)}`).not.toContain(secret);
    expect(resumeFacts(resume)).toContain('Reduced API response time by 40%');
  });

  it('sends long bullets whole, or the rewrite would lose the end', () => {
    const long = `${'Managed the depot and '.repeat(40)}saved ₦3m`;
    expect(bulletsTask({ bullets: [long], title: '', organization: '', current: false }).prompt).toContain('saved ₦3m');
  });

  it('keeps keys in headers and goes only to the chosen provider', async () => {
    const fetcher = replying({ candidates: [{ content: { parts: [{ text: 'hi' }] } }] });
    expect(await complete('gemini', config, { system: 's', prompt: 'p' }, fetcher)).toBe('hi');
    const [url, init] = fetcher.mock.calls[0]!;
    expect(String(url)).toMatch(/^https:\/\/generativelanguage\.googleapis\.com\/.*generateContent$/);
    expect(new Headers(init!.headers).get('x-goog-api-key')).toBe('k');
  });

  it('explains a rejected key and a cut-off answer', async () => {
    const ask = (fetcher: typeof fetch) => complete('openai', config, { system: '', prompt: '' }, fetcher);
    await expect(ask(replying({ error: { message: 'bad key' } }, { status: 401 }))).rejects.toMatchObject({ kind: 'auth' });
    await expect(ask(replying({ choices: [{ message: { content: '{"a' }, finish_reason: 'length' }] }))).rejects.toThrow(/cut off/);
  });
});

describe('the built-in AI', () => {
  const status = { available: true, remaining: 3, limit: 15, resetsAt: '2026-01-02T00:00:00.000Z' };

  it('knows which company processes the text', async () => {
    expect(await builtinStatus(replying({ ...status, service: 'gemini' }))).toMatchObject({ service: 'gemini', remaining: 3 });
    expect(await builtinStatus(replying({ ...status, service: 'cloudflare' }))).toMatchObject({ service: 'cloudflare' });
    // Never guess: a wrong name is worse than none.
    expect(await builtinStatus(replying(status))).toMatchObject({ service: 'unknown' });
  });

  it('is not offered where the site has no server', async () => {
    expect(await builtinStatus(async () => new Response('<html>', { headers: { 'content-type': 'text/html' } }))).toBeNull();
    expect(await builtinStatus(async () => Promise.reject(new TypeError('offline')))).toBeNull();
  });

  it('sends the task rather than a prompt, and explains failures', async () => {
    const request = summaryTask(sampleResume(), { job: createJob({ title: 'CTO', description: 'Lead' }) }).request;
    const fetcher = replying({ text: '{}' });
    expect(await runBuiltin(request, { fetcher })).toBe('{}');
    expect(JSON.parse(fetcher.mock.calls[0]![1]!.body as string)).toMatchObject({ task: 'summary', input: { job: { title: 'CTO' } } });
    await expect(runBuiltin(request, { fetcher: replying({ error: 'Used up.', resetsAt: status.resetsAt }, { status: 429 }) })).rejects.toMatchObject({ kind: 'rate-limit' });
    await expect(runBuiltin(request, { fetcher: () => Promise.reject(new DOMException('', 'TimeoutError')) })).rejects.toThrow(/too long/);
  });
});
