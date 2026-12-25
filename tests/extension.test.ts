import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// @ts-expect-error -- the popup is plain browser JS without type declarations.
const popup = (await import('../extension/popup.js')) as unknown as {
  DEFAULT_BASE_URL: string;
  buildImportUrl: (base: string, job: { title?: string; url?: string; description?: string }) => string;
  isSavableUrl: (url: string) => boolean;
  normalizeBaseUrl: (value: unknown) => string;
};

const extPath = (p: string) => fileURLToPath(new URL(`../extension/${p}`, import.meta.url));
const readExt = (p: string) => readFileSync(extPath(p), 'utf8');

interface Manifest {
  manifest_version: number;
  description: string;
  action: { default_popup: string; default_icon: Record<string, string> };
  options_page: string;
  icons: Record<string, string>;
  permissions: string[];
  host_permissions?: string[];
}

const manifest = JSON.parse(readExt('manifest.json')) as Manifest;

describe('Job Saver extension manifest', () => {
  it('is a Manifest V3 extension with popup, options and icons on disk', () => {
    expect(manifest.manifest_version).toBe(3);
    expect(manifest.action.default_popup).toBe('popup.html');
    expect(existsSync(extPath('popup.html'))).toBe(true);
    expect(existsSync(extPath(manifest.options_page))).toBe(true);
    for (const icon of Object.values(manifest.icons)) expect(existsSync(extPath(icon))).toBe(true);
  });

  it('asks only for the permissions it needs (no blanket host access)', () => {
    expect(manifest.permissions).toEqual(expect.arrayContaining(['activeTab', 'scripting', 'storage']));
    expect(manifest.host_permissions).toBeUndefined();
  });

  it('popup page loads its script and stylesheet', () => {
    const html = readExt('popup.html');
    expect(html).toContain('src="popup.js"');
    expect(html).toContain('href="popup.css"');
  });

  it('ships a downloadable zip built from the same sources', () => {
    const zip = readFileSync(fileURLToPath(new URL('../public/smartresume-job-saver.zip', import.meta.url)));
    expect(zip.subarray(0, 2).toString('latin1')).toBe('PK');
    const names = zip.toString('latin1');
    for (const entry of ['manifest.json', 'popup.js', 'popup.html', 'icons/icon128.png']) expect(names).toContain(entry);
  });

  it('fits the Chrome Web Store summary limit (132 chars)', () => {
    expect(manifest.description.length).toBeLessThanOrEqual(132);
  });

  it('documents the store publishing pack', () => {
    expect(readExt('STORE.md')).toContain('EXTENSION_STORE_URL');
  });
});

describe('Job Saver import URL (mirrors the bookmarklet contract)', () => {
  it('builds the /applications?save=1 link the tracker prefill expects', () => {
    const url = new URL(
      popup.buildImportUrl('https://smartcvs.vercel.app/', {
        title: 'Accountant — Acme',
        url: 'https://jobs.example.com/posting/42?src=board',
        description: 'We are hiring…',
      }),
    );
    expect(url.origin + url.pathname).toBe('https://smartcvs.vercel.app/applications');
    expect(url.searchParams.get('save')).toBe('1');
    expect(url.searchParams.get('title')).toBe('Accountant — Acme');
    expect(url.searchParams.get('url')).toBe('https://jobs.example.com/posting/42?src=board');
    expect(url.searchParams.get('description')).toBe('We are hiring…');
  });

  it('caps title and description lengths like the bookmarklet', () => {
    const url = new URL(popup.buildImportUrl('https://x.app', { title: 't'.repeat(200), description: 'd'.repeat(7000) }));
    expect(url.searchParams.get('title')).toHaveLength(140);
    expect(url.searchParams.get('description')).toHaveLength(6000);
  });

  it('normalizes the configured base URL, falling back to production', () => {
    expect(popup.normalizeBaseUrl(' https://cv.example.com/// ')).toBe('https://cv.example.com');
    expect(popup.normalizeBaseUrl('')).toBe(popup.DEFAULT_BASE_URL);
    expect(popup.normalizeBaseUrl('ftp://x.app')).toBe(popup.DEFAULT_BASE_URL);
    expect(popup.normalizeBaseUrl(undefined)).toBe(popup.DEFAULT_BASE_URL);
  });

  it('only offers saving on http(s) pages', () => {
    expect(popup.isSavableUrl('https://jobs.example.com/1')).toBe(true);
    expect(popup.isSavableUrl('http://localhost:3000/x')).toBe(true);
    expect(popup.isSavableUrl('chrome://extensions')).toBe(false);
    expect(popup.isSavableUrl('about:blank')).toBe(false);
    expect(popup.isSavableUrl('')).toBe(false);
  });
});
