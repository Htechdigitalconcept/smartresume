# SmartResume

A resume and cover letter builder that runs in the browser. It is free to host, needs no account, and keeps your data on your own device. AI help and cloud sync are optional.

## What it does

- **Editor** with a live preview that matches the PDF, 100 templates (12 free starters; the rest Premium), drag to reorder, undo and version history. Works on phones.
- **Import** an existing CV from PDF, Word (.docx), plain text, or a photo or scan, which is read on your device.
- **Download** as PDF, Word or plain text.
- **Resume check**: a score with reasons, grammar and spelling (British or American), and a test that reads the PDF back as text to show what screening software will find.
- **Job match**: paste an advert to see missing keywords and requirements, then make a tailored copy. You approve every change of wording.
- **Cover letters** drafted from your resume, the advert and your own notes.
- **Applications**: track each job from saved to offer, with follow-up reminders.
- **Interview prep**: likely questions for a job, with talking points from your resume.
- **Works offline** after the first visit, and can be installed like an app.
- **Backup and restore** to a single file.

The writing help works without AI, using built-in rules. It never adds facts or numbers you did not give it. AI suggestions are checked against your resume, and figures or names that are not in it are pointed out.

## Run it

You need Node 22.22 or newer.

```bash
npm install
npm run dev        # http://localhost:5173
```

| Command | What it does |
| --- | --- |
| `npm run build` | Type-check and build the static site into `dist/` |
| `npm run preview` | Serve the built site |
| `npm run verify` | Lint, type-check, unit tests and build |
| `npm run e2e` | Browser tests of the main flows, including sync against a local stand-in for Supabase. Run `npx playwright-core install chromium` once first |
| `npm run thumbnails` | Redraw the template pictures after changing a template |

No environment variables are needed. The optional ones are described in [`.env.example`](.env.example).

Every pull request runs `npm run verify` and `npm run e2e` ([`ci.yml`](.github/workflows/ci.yml)). To stop a pull request from being merged while they fail, require both checks for `main` under **Settings → Rules** on GitHub.

## AI assistant (optional)

There are two ways to get AI help: your own key, or the built-in AI if the site's owner has set it up.

### Your own key

In **Settings**, choose a provider and paste your own key: Google Gemini, Groq or OpenRouter (all have free tiers), OpenAI, Anthropic, a local [Ollama](https://ollama.com) model, or any OpenAI-compatible endpoint.

- Keys stay in your browser, are sent only to the provider you chose, and are left out of backups and sync.
- Suggestions are shown for review. Nothing changes until you apply it.
- Read the provider's data policy first. Google's free Gemini tier, for example, may use your text to improve its products.
- With Ollama and a hosted site, add the site's address to `OLLAMA_ORIGINS`.

### Built-in AI

A small server that lets visitors use AI without a key, up to a daily limit. People switch it on themselves, and the app names the company that will process their text before anything is sent. The server accepts only this app's own tasks, not free-form prompts, and logs none of the text.

| Host | AI service | How to set it up |
| --- | --- | --- |
| Cloudflare | Workers AI | On by default through [`wrangler.jsonc`](wrangler.jsonc). Remove its `ai` block to switch it off |
| Vercel | Google Gemini | Off until you set `GEMINI_API_KEY`, as below |

On Vercel, add these under **Settings → Environment Variables**, then redeploy. They are secrets of the server: never give them a `VITE_` prefix.

| Variable | |
| --- | --- |
| `GEMINI_API_KEY` | Required. A key from [Google AI Studio](https://aistudio.google.com/apikey) |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | Strongly recommended. A [Redis database](https://vercel.com/marketplace/category/storage) that counts requests. The names `KV_REST_API_URL` and `KV_REST_API_TOKEN` work too |
| `GEMINI_MODEL` | Optional. Default `gemini-3.5-flash-lite` |
| `SUPABASE_URL`, `SUPABASE_ANON_KEY` | Recommended. When set, built-in AI requires a sign-in and spends Premium credits per account (see below) instead of per browser. The `VITE_` build-time names work too |
| `SUPABASE_SERVICE_ROLE_KEY` | Required for install counting and the support inbox after the hardening migration (`20261234000000`) |
| `AI_REQUIRE_ENTITLEMENT` | Set to `1` when charging starts: only accounts with an active premium row in `entitlements` may use built-in AI |
| `TURNSTILE_SECRET_KEY` (server) + `VITE_TURNSTILE_SITE_KEY` (build) | Optional Cloudflare Turnstile bot check on built-in AI |

**Without Redis the limits are only approximate.** Vercel runs several copies of the server and each counts only what it has seen, so set a spending limit with Google as well.

**On Google's free tier, Google may use the text to improve its products and have people read it.** Resumes are personal, so a paid key is the better choice. Google requires one for apps offered to people in the EEA, Switzerland or the UK.

The daily limits can be changed on either host, as environment variables on Vercel or under `vars` in `wrangler.jsonc`:

| Variable | Counts | Cloudflare | Vercel |
| --- | --- | --- | --- |
| `AI_DEVICE_LIMIT` | each browser | 10 | 15 |
| `AI_NETWORK_LIMIT` | each internet address, which mobile users may share | 40 | 40 |
| `AI_DAILY_LIMIT` | everyone together | 250 | 250 |
| `AI_USER_LIMIT` | each signed-in account without a premium tier (host-less counting, or free tier once charging starts) | 20 | 20 |
| `AI_PREMIUM_CREDITS` | monthly built-in AI credits per Premium account (needs `20261235000000_credits.sql`) | 500 | 500 |
| `AI_PRO_CREDITS` | monthly built-in AI credits per Pro account | 1500 | 1500 |

## Put it online for free

It is a static site: `npm run build` puts it in `dist/`. The built-in AI is the only part that needs a server, so it works on Cloudflare and Vercel only.

Set `SITE_URL` (for example `https://cv.example.com`) where the site is built. Search engines and link previews are sent to that address; without it they are sent to `https://smartresumes.vercel.app`.

**Cloudflare (recommended).** It is free for a site like this, allows business use and has a data centre in Lagos.

1. In the Cloudflare dashboard, open **Workers & Pages → Create application → GitHub** and pick this repository.
2. Set the build command to `npm run build`, keep the project name `smartresume` and select **Save and Deploy**. [`wrangler.jsonc`](wrangler.jsonc) holds the rest.

After that, every push to `main` goes live.

**Get your own domain before people start using it.** Documents are saved in the browser under the site's web address. If you move from the free `workers.dev` address later, people have to back up and restore to bring them along. Add the domain under the Worker's **Settings → Domains & Routes** (Cloudflare needs to manage its DNS).

Other hosts:

| Host | Setup |
| --- | --- |
| Netlify | Import the repository; [`netlify.toml`](netlify.toml) has the settings |
| Vercel | Import the repository; [`vercel.json`](vercel.json) handles page addresses. The free plan is for non-commercial use only |
| GitHub Pages | `VITE_BASE_PATH=/<repo>/ npm run build && cp dist/index.html dist/404.html`, then publish `dist/`. Not allowed for running a business |

## Cloud sync (optional)

Sync copies resumes, cover letters and saved jobs between your devices through a [Supabase](https://supabase.com) project that you own. The free plan is enough to start.

1. Create a project, then run [`supabase/migrations/20261222000000_documents.sql`](supabase/migrations/20261222000000_documents.sql) in its SQL editor. It creates one table that each signed-in user can only see their own rows of.
2. Set two variables where the site is built, then rebuild. On your computer that is `.env.local`; on Cloudflare it is **Settings → Build → Build variables and secrets**.

   ```bash
   VITE_SUPABASE_URL=https://your-project-ref.supabase.co
   VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
   ```

   Use the **publishable** key. It is meant to be public. The build refuses a secret or `service_role` key.
3. In **Authentication → URL Configuration**, set the Site URL and add `https://your-site/**` to the Redirect URLs (and `http://localhost:5173/**` for local work), so sign-in returns people to the page they started on. On GitHub Pages the address includes the repository name.
4. **Set up custom SMTP before anyone else signs in.** Supabase's built-in email only delivers to your own team's addresses, and only a couple of messages an hour.
5. Optional: sign-in works by emailed link. To let people type a code instead (useful when the email is on another device), add `{{ .Token }}` to the *Magic link* and *Confirm sign up* email templates. New free projects can only edit templates once custom SMTP is set up.

Without the two variables there is no sync and no account: nothing else changes.

**Owner console (optional).** To monitor the site, also run
[`supabase/migrations/20261225000000_installs.sql`](supabase/migrations/20261225000000_installs.sql)
(anonymous install counting, no page tracking),
[`supabase/migrations/20261226000000_admin_stats.sql`](supabase/migrations/20261226000000_admin_stats.sql)
(aggregate counts: accounts, installs, documents created), and
[`supabase/migrations/20261227000000_admin_users_notices.sql`](supabase/migrations/20261227000000_admin_users_notices.sql)
(account list + time-windowed in-app notices) and
[`supabase/migrations/20261228000000_reviews.sql`](supabase/migrations/20261228000000_reviews.sql)
(signed-in users' star reviews, shown in a homepage carousel; the console can hide or delete them) and
[`supabase/migrations/20261229000000_admin_trends.sql`](supabase/migrations/20261229000000_admin_trends.sql)
(trend charts for installs/documents, the review-prompt funnel, and the console's system-health checks),
[`supabase/migrations/20261230000000_admin_users_activity.sql`](supabase/migrations/20261230000000_admin_users_activity.sql)
(per-account document counts + reviewed/onboarded flags in the users list),
[`supabase/migrations/20261231000000_support_messages.sql`](supabase/migrations/20261231000000_support_messages.sql)
(the in-app contact form feeding the owner-only support inbox) and
[`supabase/migrations/20261232000000_admin_audit.sql`](supabase/migrations/20261232000000_admin_audit.sql)
(the owner activity log),
[`supabase/migrations/20261233000000_traffic.sql`](supabase/migrations/20261233000000_traffic.sql)
(daily app traffic),
[`supabase/migrations/20261234000000_hardening.sql`](supabase/migrations/20261234000000_hardening.sql)
(lockdown of the installs/support writes) and
[`supabase/migrations/20261235000000_credits.sql`](supabase/migrations/20261235000000_credits.sql)
(monthly Premium AI credits, spent one per successful built-in AI answer).
Signed-in users are asked once — right after their first successful PDF/Word download —
with a dismissible "Enjoying SmartResume?" toast whose Rate-it button opens the review
dialog; the ask is recorded in account metadata (`review_prompted_at`) so it never repeats
on any device, and anyone who already reviewed is never prompted.
Then mark your own account as admin in Auth → Users
(or with the SQL comment in the stats file), sign out and back in, and open the unlisted `/noaccess` page.
Counts and the user list are owner-only; nobody's document content is ever shown.

**How it behaves**

- If the same document changed on two devices, the newer edit wins and the other copy is kept: as a version of a resume, or as a second copy of a letter.
- Deleting something deletes it on your other devices too, unless one of them has changes to it that were not synced yet.
- AI keys, version history and settings are not synced.
- **Settings → Delete cloud copy** removes your documents from the server, keeps them on the device and signs you out. Sign out on your other devices first, or they will upload their copies again.
- Supabase pauses free projects after about a week without use. Your devices keep working; restore the project in its dashboard to resume syncing.

## Privacy

Documents are stored in the browser (IndexedDB). There are no ads and no third-party trackers. When a deployment has a backend, it keeps anonymous counts so the owner can see rough usage: installs (a random ID in this browser, first/last seen at most daily) and daily traffic (visitors per day and page views per app area, against the same ID — never exact pages or content). Those counts answer through rate-limited server functions, not direct table access.
Data leaves the device when you use these features:
- **AI help** — the text needed for each suggestion goes to the provider named on screen (your own key, or the site's built-in AI, which needs a sign-in and is counted per account; the server keeps no text). Your name and contact details are left out.
- **Job-link fetching** — pasting a job link sends the address to the site's server function, which fetches the page (so the hosting provider sees the address and the server's address, never yours) and returns the readable text.
- **Support messages, reviews and welcome email** — a support message is stored in the database for the owner to read and reply to; a review you submit is shown publicly with the name and rating you gave it; new accounts may receive a welcome email sent through the configured mail server.
Clearing browser data removes local documents, so keep a backup file.

## Limits

- Photos and scans are read in English only, so check the result. Old `.doc` files need saving as `.docx` first.
- The score and job match are guides. No tool can promise how an employer's software will rank you.
- Read every suggestion before you use it, especially the wording from the built-in rules.
