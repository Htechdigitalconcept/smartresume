# Publishing the Job Saver extension (one-click install)

Browsers only allow true one-click extension installs from their stores. This file is the complete publishing pack: everything below is copy-paste ready. Once the Chrome listing is live, paste its URL into `EXTENSION_STORE_URL` in `src/features/applications/applications-page.tsx` (one line) and the in-app dialog switches from the manual .zip install to a one-click **Add to Chrome** button automatically.

## 1. Create the developer account (once, ~5 minutes)

1. Sign in with a Google account at the Chrome Web Store Developer Dashboard: https://chromewebstore.google.com/developer
2. Pay the one-time $5 developer registration fee.

## 2. Upload the package

1. In the repo root, run `npm run zip-extension` to rebuild `public/smartresume-job-saver.zip` from `extension/` (manifest.json sits at the zip root, as the store requires).
2. In the dashboard: **New item** → upload that zip → fill in the listing fields below. (Each re-upload needs a higher `version` in `extension/manifest.json` — bump it, re-run the zip script, commit.)

## 3. Listing fields (copy-paste)

- **Name:** SmartResume Job Saver
- **Summary** (120 of 132 chars — this is `description` in manifest.json):
  Save the job you are viewing straight into your SmartResume application tracker — title, link and advert text filled in.
- **Detailed description:**

SmartResume Job Saver saves the job you are looking at straight into your SmartResume application tracker.

Open any job advert, click the SmartResume icon, then Save. The tracker opens with the job title, advert link and description already filled in — ready to save, match against your resume, and tailor.

How it works:
• Uses your selected text first if you highlight the advert
• Otherwise reads the page title and description (meta / Open Graph tags)
• Falls back to the page's main text when needed
• Opens your SmartResume app (smartresumes.vercel.app by default — you can point it at your own copy in the extension's Settings)

No account needed. SmartResume is local-first: your resumes stay in your browser. The extension reads the page only when you click Save, and sends what you saved only to the SmartResume address you chose. Nothing is sent to the extension's developers, and there is no tracking.

- **Category:** Productivity
- **Language:** English
- **Homepage URL:** https://smartresumes.vercel.app/
- **Support URL:** https://smartresumes.vercel.app/applications
- **Single purpose:** Save the job advert shown in the current tab into the user's SmartResume application tracker.

### Screenshots (required — 1280×800 or 640×400 PNG)

Take these in desktop Chrome with the extension pinned to the toolbar:

1. The popup open over a task-board job advert (click the toolbar icon on a real posting).
2. The SmartResume tracker with the add-job form prefilled after saving (title, link, description visible).
3. The match page showing the saved job compared with a resume (optional but persuasive).

### Permission justifications (paste into the declaration fields)

- **activeTab:** Lets the popup know which page the user chose to save, only after the user clicks the toolbar icon.
- **scripting:** Reads the job title and advert text of that page (selection first, then meta description, then main text) at the moment the user clicks Save. No scripts run at any other time.
- **storage:** Remembers the SmartResume web address the user configured (default https://smartresumes.vercel.app).
- **Remote code:** None. All code is packaged in the extension.
- **Host permissions:** None requested — works only on the tab the user invokes it on.

### Data-use declarations

- The extension does not collect or send any data to the developer. When the user clicks Save, the job title, link and advert text are placed in a link to the SmartResume app address the user configured (default: smartresumes.vercel.app) and that page opens in the user's own browser, where the tracker stores it locally.
- No data is sold, used for advertising, or used for purposes unrelated to the single purpose above.
- **Privacy policy URL:** https://smartresumes.vercel.app/privacy

### Notes for the reviewer

SmartResume is local-first and needs no account: install, open any job advert, click the extension icon, then Save — the tracker opens with the job prefilled. The app's own "Save jobs in one click" dialog (Applications page) also offers a bookmarklet that does the same thing without the extension. The extension's Settings page lets the user change the app address (e.g. to a self-hosted copy).

## 4. After approval (makes the in-app button one-click)

1. Copy the listing URL (looks like `https://chromewebstore.google.com/detail/<slug>/<id>`).
2. Set `EXTENSION_STORE_URL` in `src/features/applications/applications-page.tsx` to that URL and commit the one-line change. The dialog then shows **Add to Chrome — one click** instead of the .zip instructions.
3. Announce it — that's the install path every non-technical user gets.

## Optional: Microsoft Edge Add-ons (free, same package)

The identical zip passes Edge certification (same Chromium code; Edge accepts the manifest as-is). Submit at the Microsoft partner dashboard (free account) for one-click install in Edge too. Firefox would need a small `browser.*` compatibility shim — not included.
