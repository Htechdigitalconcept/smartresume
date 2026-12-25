# SmartResume Roadmap

_Last updated: December 2026, from competitor research (sources at the bottom)._
_Effort key: **S** ≈ a day or two · **M** ≈ about a week · **L** ≈ several weeks, at our current build pace._

## Where we stand

SmartResume is already closer to the paid incumbents than most free tools — with a different deal for the user:

| Capability | SmartResume today | Typical competitor free tier |
| --- | --- | --- |
| Resume builder + templates | 20 ATS-safe templates, editor, live preview | Fewer free templates; premium locked |
| PDF / DOCX / TXT export | **Free, unlimited, no watermark** | Often TXT-only on free; PDF/DOCX paid |
| ATS check + job-match score | Check page + semantic match with score ring | Headline feature, often metered (5 scans/mo etc.) |
| Spelling & proofreading | Rules-based, works offline, optional AI | Rarely included |
| Examples | 43 full-section role CVs + indexable per-role pages | Sample templates, usually gated |
| Job tracker | List with stages, dates, follow-ups, saved-version snapshots | Kanban + contacts + analytics (gap ↓) |
| Browser extension | Job Saver: save any posting to the tracker | Save + **autofill applications** (gap ↓) |
| Cover letters | Builder + AI generation | Common, usually paid AI |
| Interview prep | Generated questions per job (gap: no mock practice ↓) | AI mock interviews on paid plans |
| Privacy/offline | Local-first, optional sync, PWA offline | Cloud-only, account required |

**Positioning:** the free, private, Nigerian-friendly career toolkit — build an ATS-proof CV, tailor it per job, track applications, and prep for interviews, with your data on your device and no trial traps. Competitors charge $20–30/month (or a $1.95 "trial" that renews at ~$26) for pieces of this; our free core is the wedge.

## What the research proved users want (competitor patterns)

- **A single match score + missing-skills list** against a pasted job description is the category's front door (Jobscan's Match Report, Rezi Score) — meters and gated "top 5 keywords" on free tiers (Teal).
- **AI writing inside the editor** — STAR-method bullet rewriting, per-bullet scoring (Rezi), select-text-and-rewrite with whole-resume tailoring shown as a word-level diff before accepting (JobSprout).
- **The tracker is the retention loop** — Kanban stages you drag through, contacts linked to jobs, follow-up dates, email templates, and analytics (Huntr, Teal).
- **Extensions that act on job boards** — save posting (Teal/Jobscan), autofill forms (Huntr free, Simplify), scan-in-place (Jobscan).
- **Interview practice** — AI mock interviews or question banks are now table stakes on paid tiers (Teal, Rezi, Jobscan, Huntr Pro).
- **Phrase/sample libraries** — Kickresume advertises 20,000 pre-written phrases; samples are how beginners start.
- **Programmatic SEO** — builders win search with per-role, per-country, per-template pages (Resume.io's country guidance is called out as its strength). We started this with `/examples/<role>`; it compounds.

## Roadmap

### Now — close the proven gaps with data we already have

0. **Publish the Job Saver to the Chrome Web Store** *(your step, steps in `extension/STORE.md`)*
   Unblocks the extension roadmap below and switches the in-app button to one-click install. Effort: S (submission) → then a one-line config flip from us.

1. **Bullet library by role** — S
   Turn the 43 examples' bullets (172 proven action+number+outcome lines) plus the Bullet Bank into a browsable, copy-and-edit library, grouped by role/skill. Kickresume sells exactly this as a phrase library; our copy is already written and tested. Also strengthens the role pages with a "bullet examples" block.

2. **Tracker upgrade: Kanban board, contacts, follow-up templates** — M
   Drag-and-drop stage board (Saved → Applied → Interview → Offer) alongside the list view; a contacts store linked to jobs (recruiter/hiring manager, follow-up date); one-tap follow-up and thank-you email templates (Teal/Huntr pattern). This is the daily-habit feature competitors use for retention.

3. **AI writing inside the editor, with diffs** — M
   Per-bullet rewrite (STAR structure, quantified outcomes), summary rewrite, and upgrading tailor to a JobSprout-style word-level diff the user accepts/rejects chunk by chunk. Builds on the existing Gemini integration + coach dialog; keep the offline rules fallback for every action.

4. **SEO phase 2** — S–M
   Template detail pages (`/templates/<id>`, prerendered like the examples) and experience-level CV pages ("Accountant CV with no experience", "…with 5 years' experience") generated from the same library data. Cheap, compounding traffic — the role pages are already indexed this way.

5. **Cover letter examples library** — S–M
   Sample letters per role across the letter tones (formal, enthusiastic, concise), startable and editable like the resume examples. Letters are the one builder section competitors gate hardest; samples are our differentiator and another SEO surface.

### Next — parity-plus on the category's headline features

6. **AI mock interview practice** — M–L
   Text (and optional voice) practice interviews with follow-ups and scored feedback, expanding today's question list. Teal, Rezi, Jobscan and Huntr all ship this; a rules-mode fallback keeps it useful without an AI key.

7. **Match report polish** — S–M
   Promote missing hard/soft skills and section-by-section findings to the top of the match page (Jobscan-style report), on top of the existing semantic score. Mostly surfacing analysis we already compute.

8. **Nigerian job-board wedge** — M
   Job Saver detects and one-click-saves from Jobberman, MyJobMag and NGCareers; WhatsApp deep-share for share links; salary-guide pages for top roles. No global competitor does the local boards — this is ours to own.

9. **LinkedIn optimizer lite** — M
   Score a pasted/imported headline and About section against the target role with specific fixes (Jobscan sells this standalone). Reuses the match engine and the existing LinkedIn import.

### Later — bigger bets, sequenced deliberately

10. **Application autofill extension** — L
    Fill common application forms (name, contact, links, experience) from the resume profile, Huntr/Simplify-style, auto-adding the job to the tracker. Needs the store listing (item 0) and careful anti-bot etiquette: assist, never submit blindly.

11. **Public CV profiles** — L
    Custom-slug profile pages (and eventually custom domains) on top of today's share links — Kickresume's "personal website" parity, kept optional and privacy-respecting.

12. **Sustainability: optional Pro + institutional licensing** — M–L (business decision first)
    Core stays free forever (plainly stated). Revenue candidates only where competitors already charge happily: extra AI credits beyond the built-in tier, priority cloud sync, photo/portfolio templates — and licensing for university career centres and NYSC-related programmes, a buyer profile the global tools ignore.

13. **UI languages (Hausa / Igbo / Yoruba)** — L
    Core flows first (dashboard, editor chrome, tracker). Content (templates/examples) stays English-first, matching how Nigerian CVs are written.

14. **Native mobile app** — L, only if needed
    The PWA already installs and works offline; revisit only if usage data says otherwise.

## Principles (non-negotiable, and our marketing)

- **Free core, forever:** builder, templates, PDF/DOCX/TXT export, tracker — no watermarks, no "3 downloads then pay", no trial traps that auto-renew.
- **Private by default:** data lives on the device; accounts/sync are optional; AI is bring-your-own-key or clearly metered built-in.
- **Every AI feature has an offline/rues-based path** so the app never dead-ends without a key or connection.
- **Assist, don't fabricate:** examples and AI output are illustrations to rewrite — never invented credentials, scores, or auto-submitted applications.

## How we'll know it's working

- Search Console impressions/clicks on role + template pages → first resume created (activation).
- Share of new resumes started from an example or the bullet library.
- Weekly active trackers: jobs saved per user, follow-ups acted on (Kanban item 2's success metric).
- AI rewrite acceptance rate in the editor diff view (item 3).
- Extension installs after store publication (item 0).

## Sources (competitor research, checked December 2026)

- AI resume builders compared — features & pricing: <https://resources.rework.com/tools/ai-tools/best-ai-resume-builders-2026>
- 10 builders compared (free tiers, AI credits, tailoring diffs): <https://www.jobsprout.ai/blog/best-cv-cover-letter-tools>
- Resume builder pricing verified from vendor pages: <https://www.onetworesume.com/compare/resume-builder-pricing> · <https://rezoom.io/best-resume-builder/>
- Jobscan / Teal / Huntr / Rezi tailoring comparison: <https://notchresume.com/resources/resume-tailoring-tools-compared.html>
- Teal vs Huntr (Kanban, contacts, email templates, autofill): <https://www.tealhq.com/post/teal-vs-huntr>
- Jobscan review (Match Report, LinkedIn optimizer, Auto Apply): <https://blog.fastapply.co/fastapply-vs-jobscan-review-and-comparison-2026>
- Job-seeker AI tools roundup (interview practice, analytics): <https://skillscouter.com/best-ai-tools-for-job-seekers/>
