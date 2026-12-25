/**
 * Fetches a job advert from a pasted link for the Match page: GET /api/job?url=…
 * Runs on Vercel serverless functions. The extraction and safety checks live in
 * src/lib/jobs so the Cloudflare worker and the dev server share them.
 */
import { fetchJobPage, isSameSiteRequest, jobFetchOverLimit } from '../src/lib/jobs/fetch.js';

const json = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' },
  });

export async function GET(request: Request): Promise<Response> {
  // Browsers send Origin on fetch; refusing other sites stops them using this
  // endpoint as an open proxy (the caller IP is set by Vercel itself).
  if (!isSameSiteRequest(request)) return json({ error: 'Requests must come from this site.' }, 403);
  const ip = request.headers.get('x-real-ip') ?? request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown';
  if (jobFetchOverLimit(ip)) return json({ error: 'Too many link fetches. Wait a minute and try again.' }, 429);
  const url = new URL(request.url).searchParams.get('url') ?? '';
  if (!url) return json({ error: 'Pass the job link as ?url=…' }, 400);
  try {
    const job = await fetchJobPage(url);
    return json(job);
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : 'Could not fetch that page.' }, 502);
  }
}
