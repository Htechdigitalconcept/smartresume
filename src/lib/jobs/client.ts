/** Browser side of pasting a job link: ask our /api/job endpoint first, then try a direct fetch. */
import { extractJob, type ExtractedJob } from './extract';
import { validateJobUrl } from './fetch';

export async function fetchJobFromLink(input: string): Promise<ExtractedJob> {
  const url = validateJobUrl(input);
  let endpointError: Error | undefined;

  try {
    const response = await fetch(`/api/job?url=${encodeURIComponent(url.href)}`);
    const data = (await response.json().catch(() => null)) as (ExtractedJob & { error?: string }) | null;
    if (response.ok && data?.text) return { title: data.title ?? '', company: data.company ?? '', text: data.text };
    if (data?.error) endpointError = new Error(data.error);
  } catch {
    // No /api/job on this host (static deployment) — fall through to a direct fetch.
  }

  try {
    const page = await fetch(url.href);
    if (!page.ok) throw new Error(`The page answered ${page.status}.`);
    const job = extractJob(await page.text());
    if (job.text.length < 100) throw new Error('No readable advert text was found on that page.');
    return job;
  } catch (error) {
    if (endpointError) throw endpointError;
    throw new Error(
      `${error instanceof Error ? error.message : 'Could not fetch that page.'} Some sites block this — copy the advert text instead.`,
      { cause: error },
    );
  }
}
