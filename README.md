# SmartResume

A resume and cover letter builder that runs in the browser. It is free to host, needs no account, and keeps your data on your own device. AI help and cloud sync are optional.

## What it does

- **Editor** with a live preview that matches the PDF, 8 single-column templates, drag to reorder, undo and version history. Works on phones.
- **Import** an existing CV from PDF, Word (.docx) or plain text.
- **Download** as PDF, Word or plain text.
- **Resume check**: a score with reasons, grammar and spelling (British or American), and a test that reads the PDF back as text to show what screening software will find.
- **Job match**: paste an advert to see missing keywords and requirements, then make a tailored copy.
- **Cover letters** drafted from your resume, the advert and your own notes.
- **Backup and restore** to a single file.

The writing help works without AI, using built-in rules. It never adds facts or numbers you did not give it.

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

## AI assistant (optional)

In **Settings**, choose a provider and paste your own key: Google Gemini, Groq or OpenRouter (all have free tiers), OpenAI, Anthropic, a local [Ollama](https://ollama.com) model, or any OpenAI-compatible endpoint.

- Keys stay in your browser, are sent only to the provider you chose, and are left out of backups and sync.
- Suggestions are shown for review. Nothing changes until you apply it.
- Read the provider's data policy first. Google's free Gemini tier, for example, may use your text to improve its products.
- With Ollama and a hosted site, add the site's address to `OLLAMA_ORIGINS`.

## Put it online for free

It is a static site: `npm run build` puts it in `dist/`.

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
3. In **Authentication → URL Configuration**, set the Site URL and add `https://your-site/settings` to the Redirect URLs (and `http://localhost:5173/settings` for local work). On GitHub Pages the address includes the repository name.
4. **Set up custom SMTP before anyone else signs in.** Supabase's built-in email only delivers to your own team's addresses, and only a couple of messages an hour.
5. Optional: sign-in works by emailed link. To let people type a code instead (useful when the email is on another device), add `{{ .Token }}` to the *Magic link* and *Confirm sign up* email templates. New free projects can only edit templates once custom SMTP is set up.

Without the two variables there is no sync and no account: nothing else changes.

**How it behaves**

- If the same document changed on two devices, the newer edit wins and the other copy is kept: as a version of a resume, or as a second copy of a letter.
- Deleting something deletes it on your other devices too, unless one of them has changes to it that were not synced yet.
- AI keys, version history and settings are not synced.
- **Settings → Delete cloud copy** removes your documents from the server, keeps them on the device and signs you out. Sign out on your other devices first, or they will upload their copies again.
- Supabase pauses free projects after about a week without use. Your devices keep working; restore the project in its dashboard to resume syncing.

## Privacy

Documents are stored in the browser (IndexedDB). There are no analytics or ads, and the built site blocks third-party scripts. Data leaves the device only if you set up an AI provider or sync. Clearing browser data removes local documents, so keep a backup file.

## Limits

- Scanned (image-only) PDFs cannot be imported, and old `.doc` files need saving as `.docx` first.
- The score and job match are guides. No tool can promise how an employer's software will rank you.
- Read every suggestion before you use it, especially the wording from the built-in rules.
