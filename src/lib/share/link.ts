/**
 * Shareable resume links with no server: the resume JSON is gzip-compressed
 * and base64url-encoded into the link path itself (`/r/z.…`). Anyone opening
 * the link decodes it in their browser and sees a read-only resume. Nothing
 * is uploaded anywhere, and links work on any static host.
 */
import { resumeSchema, type Resume } from '@/lib/model/schema';

const PREFIX = 'z.';
const RAW_PREFIX = 'r.';
/** A real resume serialises to far less than this; the cap stops crafted
 *  links whose tiny gzip payload expands without bound (a "gzip bomb"). */
const MAX_JSON_BYTES = 2_000_000;

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  }
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}

function base64UrlToBytes(text: string): Uint8Array<ArrayBuffer> {
  const base64 = text.replaceAll('-', '+').replaceAll('_', '/').padEnd(Math.ceil(text.length / 4) * 4, '=');
  const binary = atob(base64);
  return Uint8Array.from(binary, (c) => c.charCodeAt(0));
}

async function gzip(bytes: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>> {
  const stream = new CompressionStream('gzip');
  const bufferPromise = new Response(stream.readable).arrayBuffer();
  const writer = stream.writable.getWriter();
  // Consume write errors here so they cannot surface as unhandled rejections;
  // a real failure still rejects the read below for the caller to handle.
  await writer.write(bytes).catch(() => undefined);
  await writer.close().catch(() => undefined);
  const buffer = await bufferPromise;
  return new Uint8Array(buffer);
}

async function gunzip(bytes: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>> {
  const stream = new DecompressionStream('gzip');
  const writer = stream.writable.getWriter();
  const writing = writer.write(bytes).catch(() => undefined).then(() => writer.close()).catch(() => undefined);
  const reader = stream.readable.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_JSON_BYTES) {
      await reader.cancel().catch(() => undefined);
      throw new Error('The link expands to more than a resume could contain.');
    }
    chunks.push(value);
  }
  await writing;
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

export async function encodeResumeLink(resume: Resume, origin: string): Promise<string> {
  const json = new TextEncoder().encode(JSON.stringify(resume));
  try {
    const compressed = await gzip(json);
    if (compressed.length < json.length) return `${origin}/r/${PREFIX}${bytesToBase64Url(compressed)}`;
  } catch {
    // Compression unavailable — fall through to the raw encoding.
  }
  return `${origin}/r/${RAW_PREFIX}${bytesToBase64Url(json)}`;
}

export async function decodeResumeLink(payload: string): Promise<Resume | null> {
  try {
    const compressed = payload.startsWith(PREFIX);
    const raw = payload.startsWith(RAW_PREFIX);
    if (!compressed && !raw) return null;
    const body = payload.slice(2);
    if (!body || body.length > 120_000) return null;
    const bytes = base64UrlToBytes(body);
    if (bytes.byteLength > MAX_JSON_BYTES) return null;
    const json = compressed ? await gunzip(bytes) : bytes;
    const parsed: unknown = JSON.parse(new TextDecoder().decode(json));
    // Validate against the real schema (with its defaults) rather than trusting
    // the shape: crafted links get a clean "invalid" instead of a broken page.
    const checked = resumeSchema.safeParse(parsed);
    if (!checked.success) return null;
    // Structural sanity caps: real resumes have a handful of sections. Without
    // these, a crafted link could hand the viewer's browser 10⁵ sections to render.
    const resume = checked.data;
    if (resume.sections.length > 100 || resume.sections.some((s) => 'items' in s && Array.isArray(s.items) && s.items.length > 1000)) return null;
    return resume;
  } catch {
    return null;
  }
}
