// SmartResume Job Saver — popup logic.
//
// Mirrors the bookmarklet in the web app (see bookmarkletCode in
// src/features/applications/applications-page.tsx): it opens
// /applications?save=1&title=…&url=…&description=… so the tracker opens with
// the add-job form prefilled. The extension additionally falls back to the
// page's main text when no meta description exists.
export const DEFAULT_BASE_URL = 'https://smartresumes.vercel.app';

const TITLE_MAX = 140;
const DESC_MAX = 6000;

export function normalizeBaseUrl(value) {
  const v = String(value ?? '').trim().replace(/\/+$/, '');
  return /^https?:\/\//i.test(v) ? v : DEFAULT_BASE_URL;
}

export function isSavableUrl(url) {
  return /^https?:\/\//i.test(String(url ?? ''));
}

export function buildImportUrl(base, { title = '', url = '', description = '' } = {}) {
  const params = new URLSearchParams({
    save: '1',
    title: String(title).slice(0, TITLE_MAX),
    url: String(url),
    description: String(description).slice(0, DESC_MAX),
  });
  return `${normalizeBaseUrl(base)}/applications?${params}`;
}

// Runs inside the job page (serialized by chrome.scripting) — keep it
// self-contained: no references to anything outside this function.
function captureJobText() {
  const meta = (sel) => document.querySelector(sel)?.getAttribute('content') || '';
  const title = (meta('meta[property="og:title"]') || document.title || '').slice(0, 140);
  const selection = window.getSelection()?.toString() || '';
  const main = document.querySelector('article') || document.querySelector('main') || document.body;
  const bodyText = main && 'innerText' in main ? main.innerText || '' : '';
  const description = (selection || meta('meta[name="description"]') || meta('meta[property="og:description"]') || bodyText).slice(0, 6000);
  return { title, description };
}

function hostOf(url) {
  try {
    return new URL(url).hostname;
  } catch {
    return '';
  }
}

async function init() {
  const $ = (sel) => document.querySelector(sel);
  const titleEl = $('#job-title');
  const urlEl = $('#job-url');
  const noteEl = $('#note');
  const saveBtn = $('#save');
  const trackerLink = $('#tracker-link');

  const [{ baseUrl }, [tab]] = await Promise.all([
    chrome.storage.sync.get({ baseUrl: DEFAULT_BASE_URL }),
    chrome.tabs.query({ active: true, currentWindow: true }),
  ]);
  const base = normalizeBaseUrl(baseUrl);
  trackerLink.href = `${base}/applications`;
  titleEl.textContent = tab?.title || 'Current page';
  urlEl.textContent = hostOf(tab?.url);

  $('#options-link').addEventListener('click', (event) => {
    event.preventDefault();
    chrome.runtime.openOptionsPage();
  });

  if (!tab || !isSavableUrl(tab.url)) {
    saveBtn.disabled = true;
    noteEl.textContent = 'Open a job advert page first, then click Save.';
    return;
  }

  saveBtn.addEventListener('click', async () => {
    saveBtn.disabled = true;
    saveBtn.textContent = 'Saving…';
    let captured = { title: tab.title || '', description: '' };
    try {
      const [result] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: captureJobText });
      if (result?.result) captured = result.result;
    } catch {
      // Some pages refuse script access — saving the link alone still works.
      noteEl.textContent = 'Could not read this page — saving the link only.';
    }
    const url = buildImportUrl(base, {
      title: captured.title || tab.title || '',
      url: tab.url,
      description: captured.description || '',
    });
    await chrome.tabs.create({ url });
    window.close();
  });
}

// Only run the popup wiring in the popup page itself (the helpers above are
// also imported by tests and by the options page).
if (typeof chrome !== 'undefined' && typeof document !== 'undefined' && document.querySelector('#save')) {
  init().catch((error) => {
    const note = document.querySelector('#note');
    if (note) note.textContent = `Something went wrong: ${error?.message || error}`;
  });
}
