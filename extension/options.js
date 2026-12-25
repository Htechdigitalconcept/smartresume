import { DEFAULT_BASE_URL, normalizeBaseUrl } from './popup.js';

if (typeof chrome !== 'undefined' && typeof document !== 'undefined') {
  const input = document.querySelector('#base-url');
  const status = document.querySelector('#status');

  chrome.storage.sync.get({ baseUrl: DEFAULT_BASE_URL }, ({ baseUrl }) => {
    input.value = baseUrl || DEFAULT_BASE_URL;
  });

  document.querySelector('#options-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const value = normalizeBaseUrl(input.value);
    input.value = value;
    await chrome.storage.sync.set({ baseUrl: value });
    status.textContent = 'Saved.';
  });
}
