/**
 * Fetches a job advert from a pasted link for the Match page: GET /api/job?url=…
 * Runs on Vercel serverless functions. The extraction and safety checks live in
 * src/lib/jobs so the Cloudflare worker and the dev server share them.
 */
import { fetchJobPage } from '../src/lib/jobs/fetch.js';

const json = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8' } });

export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url).searchParams.get('url') ?? '';
  if (!url) return json({ error: 'Pass the job link as ?url=…' }, 400);
  try {
    const job = await fetchJobPage(url);
    return json(job);
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : 'Could not fetch that page.' }, 502);
  }
}
