# SmartResume Roadmap

_Last updated: December 2026, from competitor research (sources at the bottom)._
_Effort key: **S** ≈ a day or two · **M** ≈ about a week · **L** ≈ several weeks, at our current build pace._

## Where we stand

SmartResume is already closer to the paid incumbents than most free tools — with a different deal for the user:

| Capability | SmartResume today | Typical competitor free tier |
| --- | --- | --- |
| Resume builder + templates | 100 ATS-safe templates (12 free starters, 88 Premium), editor, live preview | Premium library; paid plans |
| PDF / DOCX / TXT export | **Free, unlimited, no watermark** | Often TXT-only on free; PDF/DOCX paid |
| ATS check + job-match score | Check page + semantic match with score ring | Headline feature, often metered (5 scans/mo etc.) |
| Spelling & proofreading | Rules-based, works offline, optional AI | Rarely included |
| Examples | 50 full-section role CVs + indexable per-role pages | Sample templates, usually gated |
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

1. **Bullet library by role** — S — ✅ shipped (PR #36)
   Turn the 50 examples' bullets (228 experience lines) plus the Bullet Bank into a browsable, copy-and-edit library, grouped by role/skill. Kickresume sells exactly this as a phrase library; our copy is already written and tested. Also strengthens the role pages with a "bullet examples" block.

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

    **Premium pack candidates, ranked by why people would pay** (core building/checking/tracking/PDF stays free):
    1. ~~**More AI credits + one-click tailoring** of CV and cover letter together — saves time on every application.~~ **Built:** Premium accounts spend a monthly AI credit pool (500, Pro 1500) instead of the free daily allowance, and every tracked job has a “Tailor both” action that rewords the CV copy for the advert and drafts the matching cover letter in one run.
    2. **AI mock interviews with scored feedback** — builds on the existing interview page (see items 6 and 21).
    3. **LinkedIn profile optimizer** — reuses the job-match engine and LinkedIn import.
    4. **Online portfolio page with view tracking** — shows whether recruiters opened it; extends today's share links (item 11).
    5. **Browser-extension autofill, user presses submit** — cuts repetitive form filling (see item 10); assist, never submit blindly.
    6. **Human CV review by the agency** — service income software can't copy.
    7. **Coach / career-centre dashboard** — one sale covers many users; pairs with institutional licensing above.

13. **UI languages (Hausa / Igbo / Yoruba)** — L
    Core flows first (dashboard, editor chrome, tracker). Content (templates/examples) stays English-first, matching how Nigerian CVs are written.

14. **Native mobile app** — L, only if needed
    The PWA already installs and works offline; revisit only if usage data says otherwise.

## Principles (non-negotiable, and our marketing)

- **Free core, forever:** builder, the 12 starter templates, PDF and text export, tracker — no watermarks, no "3 downloads then pay", no trial traps that auto-renew. (Word downloads and the hosted AI are Premium; Premium is currently free with a sign-in while it launches.)
- **Private by default:** data lives on the device; accounts/sync are optional; AI is bring-your-own-key or clearly metered built-in.
- **Every AI feature has an offline/rues-based path** so the app never dead-ends without a key or connection.
- **Assist, don't fabricate:** examples and AI output are illustrations to rewrite — never invented credentials, scores, or auto-submitted applications.

## How we'll know it's working

- Search Console impressions/clicks on role + template pages → first resume created (activation).
- Share of new resumes started from an example or the bullet library.
- Weekly active trackers: jobs saved per user, follow-ups acted on (Kanban item 2's success metric).
- AI rewrite acceptance rate in the editor diff view (item 3).
- Extension installs after store publication (item 0).

## Second research pass (25 December 2026) — what changed since the first roadmap

Headline: prices and paywalls did not improve — Huntr Pro is $40/mo ($26.66 on the longest cycle), Teal+ is $13/week, Jobscan Premium $49.95/mo, Simplify+ $39.99/mo — and the **paywall-at-download is still the category's loudest complaint** (Zety/Resume.io "$1.95 trial" that auto-renews ~$24–30 every 4 weeks). Our free, no-watermark core remains the wedge; the new findings below are about *which free features matter now*, mostly from watching what Simplify (the fastest-moving rival) shipped and what Huntr's published tracker data proves works.

### Build next, in this order

| # | Feature | Effort | Why it matters |
| --- | --- | --- | --- |
| 15 | **Nigerian offer checker: gross-to-net PAYE calculator (2026 Tax Act)** | S | Timely and ours alone. Since 1 Jan 2026 the first ₦800,000/yr is tax-free, then 15/18/21/23/25% bands; the old Consolidated Relief is replaced by rent relief (20% of rent, cap ₦500,000); pension is typically 8%. Nigerians routinely negotiate on gross and lose 18–24% to deductions — the calculator shows true take-home per offer and generates the negotiation phrasing ("₦X–₦Y **net monthly, after PAYE and pension**") people get wrong. Hooks into the tracker's new salary field (below) at the Offer stage. Shareable + SEO-friendly; no global competitor will ever build Nigerian PAYE. |
| 16 | **Tracker salary fields + pipeline analytics-lite** | S–M | `JobPosting` today has no salary field at all, yet every rival tracks advertised/expected/offered pay. Add those three fields, then compute from data we already store: response rate, interview rate, time-in-stage, follow-ups overdue, conversion by source. Benchmarks exist to show users honestly (Huntr's Q1 2026 data from 139,927 applications: tailored resumes convert ~4.2% vs ~2.1% untailored; 11–20 quality applications beat 100 sprayed ones ~3.5×). Metrics/analytics are a paid tier at Huntr and Simplify+ — free here, and it makes the tracker feel like a coach, not a list. Add per-stage checklists (Teal pattern) while in there. |
| 17 | **Application answers vault** | S | Saved, reusable answers — salary expectation (net!), notice period, "why this company", relocation, referees — inserted into letters, follow-ups and (later) autofill. Simplify gates AI application answers behind Simplify+; a private local vault is on-brand and phishing-safe. Also where the recruiter-safety checklist lives (item 20). |
| 18 | **Country-format guidance ("Japa mode")** | S–M | One resume, three conventions. Nigeria: state NYSC status (discharged/serving/exempt) — omitting it gets graduates culled — but private-sector guidance now says drop date of birth/marital status/state of origin/LGA from the CV itself (forms still ask), photo only if requested. UK: ~2 pages, no photo/DOB. US: 1 page early-career, no photo/age/DOB/marital details. A target-country switch in the editor/checker that flags what to remove/keep per market, plus +234 phone formatting. Huge for Nigerians applying to remote/foreign roles; pure guidance content = SEO surface too. |
| 19 | **Teal-style keyword toggle (green / yellow / red)** | M | Teal's best idea, now buildable because the Bullet Bank/library shipped: on the Match page, a missing keyword that already exists in the user's Bullet Bank (or another resume version) shows as yellow — "you have this, switch the bullet on" — one click inserts the proven bullet instead of just adding a naked skill word. Green = in this resume, red = genuinely missing. Directly upgrades tailoring from keyword-list to master-resume assembly. |
| 20 | **Recruiter-verification checklist for WhatsApp contacts** | S | In Nigeria the hiring conversation moves from LinkedIn to WhatsApp within 1–3 messages, and so do the scams (fake recruiters charging "processing fees", harvesting NIN/BVN/photos). When a contact is added, show a short trust checklist: no fee ever, company-domain email, never send NIN/BVN/bank details before an offer, verify via the company's official channels. Tiny feature, deeply local, protects users — and competitors cannot copy the local knowledge credibly. |

### Then

21. **One-way video interview practice + STAR story bank** — M. The interview format employers now actually run is one-way recorded video (HireVue-style: ~30s prep, 1–3 min answer, limited retakes), not just human Q&A. Our interview page is a question list today. Upgrade: timed practice recording locally in the browser (nothing uploaded — the privacy wedge vs Huru's video), scored on structure/specificity, and a **story bank** that turns resume bullets into 5–6 reusable STAR stories (teamwork, conflict, failure, initiative, proud result) under 150 words each. Practice only — never a live-answer aid.
22. **Recruiting-email status suggestions (paste-first)** — M. Simplify's newest retention feature: connect Gmail, and recruiting emails matched to tracked jobs suggest stage changes ("we'd like to move forward" → Interviewing) that the user approves/declines. Our privacy-first version: paste or forward the email text, we suggest the move and draft the reply — no OAuth, no inbox access, works offline. Full Gmail connect only later, if ever, and only opt-in.
23. **Assisted autofill in the Job Saver extension** — M–L (needs store publication, old item 0). Huntr (unlimited, free) and Simplify (free Copilot, no cap) made autofill table stakes. Fill name/contact/links/experience from the profile and the answers vault; **the user reviews and presses Submit**; the job lands in the tracker automatically. This is the assisted version — see the skip list for why auto-submit stays out.
24. **SEO phase 2 + Nigerian salary-guide pages** — unchanged from items 4/8, now with data: per-role salary pages using published ranges (e.g. MaxisHR/MyJobMag 2026: junior dev ₦200–400k/mo, mid-level ₦400–800k; formal-sector median far lower outside Lagos/Abuja — publish ranges with sources and caveats, never fake precision).

### Deliberately skip (the research says these are traps)

- **Auto-apply / submit-without-review** (Simplify Autopilot, 100 credits/week just to meter the risk). Contradicts *assist, don't fabricate*, and one bad auto-submit costs more trust than a year of marketing buys. Autofill-assisted (item 23) only.
- **Live interview copilots** (Final Round AI, ~$150/mo, feeds answers during a real interview). An arms race we lose on ethics and employer detection; our practice mode (item 21) is the defensible version.
- **Black-box "ATS scores" and our own job board/matches feed.** Users already distrust score theatre — our Parse Vision + PDF read-back ("here is the exact text we extracted") is the honest answer; market it harder instead. And Huntr itself doesn't find jobs — a matches feed means crawling Jobberman/MyJobMag against their interests; deep-linking users to set up alerts there is better leverage.
- **AI-agent connectors (ChatGPT/Claude)** that Simplify now offers free-with-limits. Interesting distribution, wrong season for us — watch, don't chase.

### What did not change

The competitor price ladder ($27–50/mo), the free-core positioning, and the remaining original Now items (SEO phase 2, cover-letter examples) all stand. Items 3 (AI rewrite with diffs) and 6 (mock interviews) are still valid — items 19/21 above sharpen how to build them: diff-first tailoring via the yellow-toggle, and one-way-video practice instead of generic voice chat.

## Sources (competitor research, checked December 2026)

- AI resume builders compared — features & pricing: <https://resources.rework.com/tools/ai-tools/best-ai-resume-builders-2026>
- 10 builders compared (free tiers, AI credits, tailoring diffs): <https://www.jobsprout.ai/blog/best-cv-cover-letter-tools>
- Resume builder pricing verified from vendor pages: <https://www.onetworesume.com/compare/resume-builder-pricing> · <https://rezoom.io/best-resume-builder/>
- Jobscan / Teal / Huntr / Rezi tailoring comparison: <https://notchresume.com/resources/resume-tailoring-tools-compared.html>
- Teal vs Huntr (Kanban, contacts, email templates, autofill): <https://www.tealhq.com/post/teal-vs-huntr>
- Jobscan review (Match Report, LinkedIn optimizer, Auto Apply): <https://blog.fastapply.co/fastapply-vs-jobscan-review-and-comparison-2026>
- Job-seeker AI tools roundup (interview practice, analytics): <https://skillscouter.com/best-ai-tools-for-job-seekers/>

Second-pass sources (checked 25 December 2026):

- Competitor pricing/features re-verified (Teal/Huntr/Jobscan/Rezi/Simplify): <https://hackceleration.com/labs/to-watch/new-ai-resume-builders> · <https://www.oaki.io/blog/best-ai-resume-tailoring-tools> · <https://simplify.jobs/blog/best-ai-job-search-tools-2027>
- Paywall-at-download complaints: <https://unstar.app/es-ES/blog/resume-io-zety-canava-indeed-novoresume-resume-builder-apps-ranked-2026> · <https://www.wobo.ai/blog/resume-io-review/>
- Tracker patterns (checklists, contacts, Gmail suggestions, autofill): <https://simplify.jobs/blog/best-job-application-trackers-2026> · <https://www.tealhq.com/post/teal-vs-huntr> · <https://help.simplify.jobs/en/help/articles/0236686-email-integration>
- What actually converts (139,927 tracked applications): <https://huntr.co/research/job-search-trends-q1-2026>
- Mock interviews & one-way video format: <https://nailedit.ai/best-ai-mock-interview/> · <https://interviewreflex.com/ai-interview-help/can-you-use-ai-on-a-hirevue-interview>
- Nigeria Tax Act 2025 / PAYE 2026 bands & rent relief: <https://www.safeguardglobal.com/resources/blog/nigeria-tax-act-2025/> · <https://snapiro.com/blog/nigeria-tax-act-2025-explained/> · <https://nigeriacareers.ng/blog/salary-negotiation-tips-nigerian-professionals>
- Nigeria vs UK vs US CV conventions (NYSC, photo, DOB): <https://talentapply.io/blog/one-page-or-two-cv-length-norms-in-nigeria-vs-the-uk-vs-the-us> · <https://www.resumefast.io/blog/nigerian-cv-format>
- WhatsApp recruiting in Nigeria + scam patterns: <https://bossbot.uk/blog/whatsapp-recruitment-nigeria> · <https://www.jobmeter.app/blog/spot-fake-jobs--scam-interviews-nigeria>
- Parser vs matcher (why honest extraction beats scores): <https://blog.parakeet-ai.com/ats-resume-checker-with-job-description/>
