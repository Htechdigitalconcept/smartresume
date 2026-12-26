// @vitest-environment jsdom
/** The Google Identity Services loader: script injection, outcomes, and the nonce helpers. */
import { webcrypto } from 'node:crypto';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Gsi from '@/lib/sync/google-gsi';

const SDK_SRC = 'https://accounts.google.com/gsi/client';

let gsi: typeof Gsi;

beforeAll(() => {
  vi.stubGlobal('crypto', webcrypto);
});

beforeEach(async () => {
  document.head.querySelectorAll('script').forEach((s) => s.remove());
  delete (window as { google?: unknown }).google;
  vi.resetModules();
  gsi = await import('@/lib/sync/google-gsi');
});

afterEach(() => {
  document.head.querySelectorAll('script').forEach((s) => s.remove());
  delete (window as { google?: unknown }).google;
});

describe('loadGoogleSdk', () => {
  it('injects the GIS script once and resolves true when it loads', async () => {
    const pending = gsi.loadGoogleSdk();
    const script = document.head.querySelector<HTMLScriptElement>(`script[src="${SDK_SRC}"]`);
    expect(script).not.toBeNull();
    // A second call reuses the same pending load instead of injecting again.
    expect(gsi.loadGoogleSdk()).toBe(pending);

    (window as { google?: unknown }).google = { accounts: { id: { initialize: () => undefined } } };
    script!.dispatchEvent(new Event('load'));
    await expect(pending).resolves.toBe(true);
  });

  it('resolves false when the script fails, so callers fall back to the redirect flow', async () => {
    const pending = gsi.loadGoogleSdk();
    const script = document.head.querySelector<HTMLScriptElement>(`script[src="${SDK_SRC}"]`);
    script!.dispatchEvent(new Event('error'));
    await expect(pending).resolves.toBe(false);
  });

  it('resolves false when the script loads but exposes no usable API', async () => {
    const pending = gsi.loadGoogleSdk();
    const script = document.head.querySelector<HTMLScriptElement>(`script[src="${SDK_SRC}"]`);
    script!.dispatchEvent(new Event('load'));
    await expect(pending).resolves.toBe(false);
  });

  it('short-circuits when the SDK is already present', async () => {
    (window as { google?: unknown }).google = { accounts: { id: { initialize: () => undefined } } };
    await expect(gsi.loadGoogleSdk()).resolves.toBe(true);
    expect(document.head.querySelector(`script[src="${SDK_SRC}"]`)).toBeNull();
  });
});

describe('nonce helpers', () => {
  it('hashes to the SHA-256 hex digest', async () => {
    await expect(gsi.sha256Hex('abc')).resolves.toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
  });

  it('makes fresh 32-char hex nonces', () => {
    const a = gsi.newNonce();
    const b = gsi.newNonce();
    expect(a).toMatch(/^[0-9a-f]{32}$/);
    expect(b).toMatch(/^[0-9a-f]{32}$/);
    expect(a).not.toBe(b);
  });
});
