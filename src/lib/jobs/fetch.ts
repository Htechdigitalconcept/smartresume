/**
 * Fetches a job advert page and extracts its text. Used by the Vercel function
 * (api/job.ts), the Cloudflare worker and the Vite dev server, so pasting a
 * job link works everywhere the app runs. Includes SSRF guardrails: public
 * http(s) only, no credentials, no localhost or private/reserved addresses.
 */
import { extractJob, type ExtractedJob } from './extract.js';

const MAX_PAGE_BYTES = 2_000_000;
const TIMEOUT_MS = 12_000;

const PRIVATE_HOST =
  /^(localhost|.*\.local|.*\.internal|0\.0\.0\.0|::1|127\.\d+\.\d+\.\d+|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|169\.254\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.\d+\.\d+)$/i;

export function validateJobUrl(input: string): URL {
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    throw new Error('That does not look like a web address. Paste the full link, starting with https://');
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error('Only http(s) job links can be fetched.');
  }
  if (url.username || url.password) throw new Error('Links with a username or password cannot be fetched.');
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (PRIVATE_HOST.test(host)) throw new Error('That address points inside a private network and cannot be fetched.');
  return url;
}

export async function fetchJobPage(input: string): Promise<ExtractedJob & { url: string }> {
  const url = validateJobUrl(input);
  let response: Response;
  try {
    response = await fetch(url, {
      headers: {
        'user-agent':
          'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
        accept: 'text/html,application/xhtml+xml,text/plain;q=0.8',
      },
      redirect: 'follow',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (error) {
    throw new Error(
      `Could not fetch that page (${error instanceof Error ? error.message : 'network error'}). Some sites block this — copy the advert text instead.`,
      { cause: error },
    );
  }
  if (!response.ok) {
    throw new Error(`The page answered ${response.status}. It may need you to sign in — copy the advert text instead.`);
  }
  const declared = Number(response.headers.get('content-length') ?? 0);
  if (declared > MAX_PAGE_BYTES) throw new Error('That page is too large to fetch. Copy the advert text instead.');
  const html = (await response.text()).slice(0, MAX_PAGE_BYTES);
  const job = extractJob(html);
  if (job.text.length < 100) {
    throw new Error(
      'No readable advert text was found on that page — it may load with JavaScript. Select the advert and copy its text instead.',
    );
  }
  return { ...job, url: url.href };
}
