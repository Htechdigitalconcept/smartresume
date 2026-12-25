/**
 * Shareable resume links with no server: the resume JSON is gzip-compressed
 * and base64url-encoded into the link path itself (`/r/z.…`). Anyone opening
 * the link decodes it in their browser and sees a read-only resume. Nothing
 * is uploaded anywhere, and links work on any static host.
 */
import type { Resume } from '@/lib/model/schema';

const PREFIX = 'z.';
const RAW_PREFIX = 'r.';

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
  const bufferPromise = new Response(stream.readable).arrayBuffer();
  const writer = stream.writable.getWriter();
  await writer.write(bytes).catch(() => undefined);
  await writer.close().catch(() => undefined);
  const buffer = await bufferPromise;
  return new Uint8Array(buffer);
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

const isResume = (value: unknown): value is Resume =>
  Boolean(
    value &&
      typeof value === 'object' &&
      typeof (value as Resume).id === 'string' &&
      typeof (value as Resume).name === 'string' &&
      Array.isArray((value as Resume).sections) &&
      (value as Resume).profile &&
      typeof (value as Resume).profile === 'object',
  );

export async function decodeResumeLink(payload: string): Promise<Resume | null> {
  try {
    const compressed = payload.startsWith(PREFIX);
    const raw = payload.startsWith(RAW_PREFIX);
    if (!compressed && !raw) return null;
    const body = payload.slice(2);
    if (!body || body.length > 120_000) return null;
    const bytes = base64UrlToBytes(body);
    const json = compressed ? await gunzip(bytes) : bytes;
    const parsed: unknown = JSON.parse(new TextDecoder().decode(json));
    return isResume(parsed) ? parsed : null;
  } catch {
    return null;
  }
}
