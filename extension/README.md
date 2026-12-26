# SmartResume Job Saver (browser extension)

One-click job capture for Chromium browsers (Chrome, Edge, Brave): open a job advert, click the SmartResume toolbar icon, and the job opens in your SmartResume application tracker with title, link and advert text filled in — ready to save and match against your resume.

It does exactly what the in-app bookmarklet does (same `/applications?save=1…` link), but without needing a bookmarks bar. When the page has no meta description, it falls back to the page's main text; if you select text first, your selection wins.

## Install

1. Download `smartresume-job-saver.zip` (from the app: **Applications → Save jobs in one click**, or rebuild it — see below) and unzip it anywhere.
2. Open `chrome://extensions` (Edge: `edge://extensions`).
3. Turn on **Developer mode** (top right).
4. Click **Load unpacked** and select the unzipped folder.
5. Pin the SmartResume icon to the toolbar. On any job page, click it, then **Save to SmartResume**.

No account, store approval or extra permissions are needed: the extension stores only the SmartResume web address you choose (default `https://smartresumes.vercel.app`, changeable in its Settings). It reads the current page only when you click Save, and sends the result only to that address. Nothing else leaves your browser.

## Develop

Files: `manifest.json`, `popup.html/css/js`, `options.html/js`, `icons/`. Plain HTML/CSS/JS, no build step — edit and reload the extension from `chrome://extensions`.

Rebuild the downloadable zip (written to `public/smartresume-job-saver.zip` so the app can offer it as a download):

```sh
npm run zip-extension
```

Commit the rebuilt zip whenever extension files change.
