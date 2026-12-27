/**
 * User guide content: one section per job the user came to do, in the order
 * a job search actually flows (build → check → tailor → track → apply →
 * interview). Kept as plain data so the page can search/filter it and tests
 * can assert every section keeps its steps and working links.
 */

export interface GuideLink {
  to: string;
  label: string;
}

export interface GuideSection {
  id: string;
  title: string;
  summary: string;
  steps: string[];
  tip?: string;
  links: GuideLink[];
  /** Search synonyms users might type instead of our wording. */
  keywords: string[];
}

export const GUIDE_SECTIONS: GuideSection[] = [
  {
    id: 'quick-start',
    title: 'Start here: your first resume in 10 minutes',
    summary: 'The shortest path from empty dashboard to a CV you can send.',
    steps: [
      'On the home page, choose a starting point: create a resume from a template, import your existing CV, or explore with a sample resume.',
      'Add your contact details, summary, work experience and education. Write achievements, not duties — "Grew Instagram followers from 2,000 to 18,000 in six months" beats "managed social media".',
      'Put a number on results wherever you honestly can (money saved, customers served, time cut, targets hit).',
      'Open Resume check and fix what it flags, then export your PDF.',
      'Save the job advert on the Job match page and tailor a copy for that role before you apply.',
    ],
    tip: 'Stuck on wording? Copy a strong bullet from Examples or the Bullet Library, then rewrite it with your own facts.',
    links: [
      { to: '/', label: 'Go to your resumes' },
      { to: '/templates', label: 'Browse templates' },
      { to: '/import', label: 'Import an existing CV' },
    ],
    keywords: ['beginner', 'first', 'new', 'start', 'getting started', '10 minutes'],
  },
  {
    id: 'build',
    title: 'Build and edit your resume',
    summary: 'Sections, templates and the live preview — the editor basics.',
    steps: [
      'Open any resume to edit it. The preview on screen is exactly what your PDF will look like — what you see is what you send.',
      'Fill in your profile once, then add sections in the order employers expect: summary, skills, experience, education, certifications.',
      'Add, remove or reorder sections and experience entries as your story changes. Keep standard section names ("Work Experience", "Skills") so screening software recognises them.',
      'Change template, font and colours from the templates page or the editor. Every template is single-column and ATS-safe, so switching looks never breaks parsing. Twelve starter templates are free for everyone — no sign-in needed; the full library is Premium (gold sparkle badge), currently free with a free sign-in.',
      'Your work saves automatically on this device as you type.',
    ],
    tip: 'One page is enough for most people early in their career; two pages is normal with 5+ years of experience. Let the content, not padding, decide.',
    links: [
      { to: '/templates', label: 'See the templates' },
      { to: '/', label: 'Open your resumes' },
    ],
    keywords: ['editor', 'edit', 'sections', 'template', 'font', 'preview', 'one page', 'two pages'],
  },
  {
    id: 'examples',
    title: 'Learn from 50 example resumes',
    summary: 'Complete resumes by role — summary, experience, skills, education and more.',
    steps: [
      'Browse the examples gallery and search by role or skill (for example "nurse", "accountant" or "data").',
      'Open a role page to see the full resume: summary, quantified bullets, skills, education, certifications and projects where they fit the job.',
      'Copy bullet ideas and adapt them to your own experience. Examples show you the pattern — action verb, task, measurable result.',
      'Better still, start your own resume from an example’s structure instead of a blank page.',
    ],
    tip: 'Never copy an example’s job titles, employers, certificates or numbers as if they were yours. Recruiters check, and invented credentials end applications.',
    links: [{ to: '/examples', label: 'Browse examples' }],
    keywords: ['sample', 'samples', 'role', 'nurse', 'accountant', 'teacher', 'copy'],
  },
  {
    id: 'bullets',
    title: 'Bullet Bank & Bullet Library',
    summary: 'Keep your best achievement lines ready to reuse in every resume.',
    steps: [
      'Open the Bullet Bank. Your saved lines live under "My Bullet Bank".',
      'Search the "Bullet Library" tab for proven bullets from the example resumes — filter by role or category, or search words like "excel" or "customers".',
      'Copy a library bullet to adapt it, or save it to your bank with one click.',
      'When a bullet works well on a real resume, save that version to your bank — next application, you start from proven wording, not a blank line.',
    ],
    tip: 'A strong bullet is 15–25 words: strong verb + what you did + the measurable result. The bank tells you when a line is weak, vague or missing a number.',
    links: [{ to: '/bullets', label: 'Open the Bullet Bank' }],
    keywords: ['bullets', 'achievements', 'phrases', 'saved lines', 'reuse'],
  },
  {
    id: 'import',
    title: 'Import an existing CV',
    summary: 'Turn a PDF, Word file, photo or LinkedIn export into an editable resume.',
    steps: [
      'Open Import CV and upload your file — PDF, Word (.docx), text, or photos of a printed CV. Files are read on your device; nothing is uploaded.',
      'Or import from LinkedIn: request your archive on LinkedIn (Settings → Data privacy → Get a copy of your data), then upload the ZIP or its CSV files here.',
      'Or paste CV text directly if you have it handy.',
      'Read the "What we found" summary, fix anything the importer misread, then open the resume and tidy it in the editor.',
    ],
    tip: 'No importer is perfect — headings, tables and two-column layouts can scramble. Five minutes of checking here saves embarrassment later.',
    links: [{ to: '/import', label: 'Import a CV' }],
    keywords: ['upload', 'linkedin', 'pdf', 'docx', 'word', 'photo', 'existing cv', 'convert'],
  },
  {
    id: 'check',
    title: 'Check your resume before you send it',
    summary: 'Writing, spelling and an honest look at how ATS software reads you.',
    steps: [
      'Open your resume and choose Resume check.',
      'Fix the flagged items, most important first: missing quantified results, vague bullets, spelling and grammar.',
      'Look at Parse Vision: it simulates what Workday, Greenhouse, Lever, Taleo and iCIMS would extract from your resume — renamed section titles and odd dates are the usual culprits.',
      'Try the PDF read-back: it builds your PDF, extracts its text the way screening software does, and shows you exactly what was recovered.',
    ],
    tip: 'Our scores are guidance, not the employer’s score — beware any tool promising "you will pass the ATS". The read-back text is the ground truth.',
    links: [
      { to: '/', label: 'Open a resume, then its Resume check' },
      { to: '/privacy', label: 'How your resume stays private' },
    ],
    keywords: ['ats', 'parse', 'parsing', 'spelling', 'grammar', 'proofread', 'score', 'read back', 'workday', 'greenhouse'],
  },
  {
    id: 'match',
    title: 'Tailor your resume to a job advert',
    summary: 'Compare your resume with the advert, fix the gaps, send a copy made for that job.',
    steps: [
      'Open Job match, paste the job advert text (or save it from the Job Saver extension), and pick the resume to compare.',
      'Read the missing keywords and stated requirements. These are questions, not instructions.',
      'Tick only the skills you genuinely have. The tailor then rewrites a copy of your resume — your original stays untouched.',
      'Watch the keyword-stuffing warning: repeating a word nine times in skills helps nobody and flags modern parsers. Use each real skill in context, in the advert’s own wording.',
    ],
    tip: 'Tailored applications convert roughly twice as often as generic ones in large tracker datasets. Ten minutes of tailoring beats ten extra applications.',
    links: [{ to: '/match', label: 'Open Job match' }],
    keywords: ['tailor', 'keywords', 'job description', 'jd', 'customise', 'customize', 'matching', 'requirements'],
  },
  {
    id: 'letters',
    title: 'Cover letters',
    summary: 'A letter drafted from your resume and the job, in four tones.',
    steps: [
      'Open Cover letters and start a new letter from the resume you are sending.',
      'Add the hiring manager, company and role, and anything specific you learned about the company — the more you tell it, the more specific the draft.',
      'Pick a tone — professional, enthusiastic, concise or formal — then edit in your own voice before sending.',
      'Keep it to one page: why this role, why you, proof with one or two numbers, and a clear closing line.',
    ],
    tip: 'Re-read the draft as the recruiter: every sentence should answer "why this person, why this job, why now".',
    links: [{ to: '/letters/new', label: 'Write a cover letter' }],
    keywords: ['cover letter', 'application letter', 'tone', 'hiring manager'],
  },
  {
    id: 'tracker',
    title: 'Track your applications: list and board',
    summary: 'Every application in one place, from saved advert to offer.',
    steps: [
      'Save jobs as you find them: with the Job Saver browser extension on any job page, from Job match, or by adding one by hand. The full advert text is saved with it, so it is still there if the posting comes down.',
      'Move each job through Saved → Applied → Interview → Offer → Closed. Use the list for detail — with a search box for finding a title or company fast — or switch to the board and drag cards between columns. On a phone the board stacks by stage instead: use each card’s stage menu to move it.',
      'Record the closing date, the date you applied and a follow-up date about a week later — the dashboard and sidebar flag follow-ups that are due.',
      'Attach the exact resume (and letter) you sent — a snapshot is kept, so you always know what each employer received.',
      'Download the Apply Kit for a job: your CV and letter, honestly named, in one ZIP with an application checklist that includes your saved answers.',
    ],
    tip: 'Log the job the day you find it, not after you apply — and set the follow-up date the moment you apply. Those two habits are the whole tracker.',
    links: [{ to: '/applications', label: 'Open your tracker' }],
    keywords: ['tracker', 'kanban', 'board', 'columns', 'drag', 'stages', 'follow up', 'deadline', 'closing date', 'apply kit', 'checklist'],
  },
  {
    id: 'contacts',
    title: 'Contacts and follow-up messages',
    summary: 'The people behind each application, and polite messages ready to send.',
    steps: [
      'In the tracker, open the Contacts tab and add recruiters, hiring managers and referrals — role, company, email, phone and notes.',
      'Link a contact to a job from that job’s Details. Linked names then show on the card, in the board and in the list.',
      'When it is time to chase or thank someone, use Draft message to prepare a follow-up, thank-you or application message, then copy it, send it by email, or copy it for WhatsApp.',
      'Deleting a contact asks first and unlinks them from their jobs — the applications themselves stay put.',
    ],
    tip: 'One polite follow-up about a week after applying is normal and expected. Two is pushing it; three damages you.',
    links: [{ to: '/applications', label: 'Open contacts in the tracker' }],
    keywords: ['contacts', 'recruiter', 'hiring manager', 'referral', 'follow up email', 'thank you', 'whatsapp', 'message', 'template'],
  },
  {
    id: 'interview',
    title: 'Prepare for interviews',
    summary: 'Likely questions for a tracked job, built from the advert and your experience.',
    steps: [
      'Open the tracked job in Applications and go to its interview prep.',
      'Add the job advert if it is not there yet — the questions come from what the advert asks for.',
      'Read the questions with your resume beside you and note talking points from your own experience for each one.',
      'Shape answers with STAR: Situation, Task, Action, Result — and always land on the result, with a number where you have one.',
    ],
    tip: 'Prepare five or six true stories (a success, a failure, a disagreement, learning fast, helping a customer) — most interview questions are those stories in different clothes.',
    links: [{ to: '/applications', label: 'Open a tracked job’s interview prep' }],
    keywords: ['interview', 'questions', 'star', 'answers', 'practice'],
  },
  {
    id: 'test-sprint',
    title: 'Practise aptitude tests (Premium)',
    summary: 'Career-specific aptitude practice — AI-written papers for your chosen career, as guess-and-check learning or a full timed mock.',
    steps: [
      'Open Test Sprint and try the free sample question first — no timer, just the style of the real papers.',
      'Choose your career (or type your own) and the level you are applying for. Full papers are Premium — sign in free (Google or email & password) to unlock them; the sample stays free either way.',
      'Pick how to practise: Guess & check shows instantly whether your tap was right, with the working explained; the Timed mock is 12 questions in 12 minutes, like the real screening.',
      'With AI on, your paper is written fresh for your career. Either way, questions you have practised are remembered on this device, so your next paper brings new ones — never repeats.',
      'Finish to see your score by section, how sharp your first guesses were, and a worked explanation for every question. Then run another fresh paper.',
    ],
    tip: 'Warm up with Guess & check to learn the patterns, then prove yourself in a Timed mock. Watch your first-guess score: when instinct stops guessing wrong, the clock stops being the enemy.',
    links: [{ to: '/test-sprint', label: 'Open Test Sprint' }],
    keywords: ['aptitude', 'screening test', 'graduate trainee', 'numerical reasoning', 'verbal reasoning', 'mock test', 'timed practice', 'guess and check', 'test sprint', 'premium'],
  },
  {
    id: 'share-export',
    title: 'Export and share your resume',
    summary: 'PDF and text downloads free, no watermark — and share links that need no server.',
    steps: [
      "Export as PDF (best for applying online), plain text (.txt — the most literal ATS test of your content), or Word (.docx, when a form asks for it — a Premium perk, free with a sign-in while Premium launches). Downloads carry no watermark.",
      'Or create a share link: the resume travels inside the link itself and opens read-only in the other person’s browser. Nothing is uploaded to SmartResume.',
      'Send the link by WhatsApp, email or any chat — it works on any static host and needs no account on either side.',
    ],
    tip: 'If a form says "PDF preferred", send the PDF. If it insists on Word, send the .docx — never a scanned image of your CV.',
    links: [{ to: '/', label: 'Open a resume to export or share it' }],
    keywords: ['download', 'pdf', 'docx', 'txt', 'share link', 'send', 'whatsapp'],
  },
  {
    id: 'settings-ai',
    title: 'Settings and optional AI',
    summary: 'Defaults, your details, reusable answers — and AI only if you switch it on.',
    steps: [
      'In Settings, set your defaults for new resumes (language en-GB or en-US, template) and your contact details, so new resumes start filled in.',
      'Add your Application answers — notice period, salary expectation, NYSC status — once, and they appear in your Apply Kit checklist for every job.',
      'AI is optional. The hosted built-in AI is a Premium perk (free with a free sign-in while Premium launches) — or bring your own Gemini API key, or run a local model on your own computer, both free. If you never configure a provider, every feature still works with the built-in writing tools.',
      'When you press an AI button, only the text needed for that task is sent to your chosen provider — not your name or contact details.',
    ],
    tip: 'Treat AI drafts like a fast junior writer: useful first drafts, yours to check. Never send an AI answer containing a fact you cannot stand behind.',
    links: [{ to: '/settings', label: 'Open Settings' }],
    keywords: ['ai', 'gemini', 'api key', 'artificial intelligence', 'answers', 'salary expectation', 'notice period', 'defaults'],
  },
  {
    id: 'privacy-backup',
    title: 'Your data: privacy, backup and offline',
    summary: 'Local-first means your work lives on your device — back it up like it matters.',
    steps: [
      'Your resumes, letters, jobs and settings are stored in this browser on your device (IndexedDB). There is no SmartResume account holding your content unless you sign in for cloud sync — free (Google, or email & password), recommended for backup across devices, and it unlocks Premium templates, Word downloads, hosted AI help and Test Sprint papers (all free with a sign-in while Premium launches). Everything also works locally with no account at all.',
      'Install SmartResume as an app (PWA) and it keeps working offline — useful on expensive or patchy connections.',
      'In Settings → Your data, download a backup file regularly. Backups include resumes, versions, letters, job descriptions and preferences — never API keys.',
      'To restore, choose "merge" to add backup contents to what is here, or "replace" to start from the backup alone.',
      'Cloud sync is off by default. Turning it on is free and recommended: sign in with your email in Settings → Cloud sync, and your work backs up and follows you across devices — Premium templates, Word downloads, hosted AI help and Test Sprint papers unlock too (free while Premium launches).',
    ],
    tip: 'Clearing browser data or site storage deletes local work. A backup downloaded today is the difference between an annoyance and a lost career history.',
    links: [
      { to: '/settings', label: 'Back up in Settings' },
      { to: '/privacy', label: 'Read the privacy page' },
    ],
    keywords: ['privacy', 'backup', 'restore', 'offline', 'install', 'pwa', 'sync', 'deleted', 'lost data'],
  },
  {
    id: 'faq',
    title: 'Common questions and fixes',
    summary: 'The problems people actually hit, and the two-minute fixes.',
    steps: [
      '"The advert is gone." No problem — the tracker saved the full advert text when you saved the job. Open the job in Applications to reread it.',
      '"A spelling fix did not stick." Click the suggested replacement to apply it, then check the sentence again — suggestions are drafts until you accept them.',
      '"My PDF looks different from the preview." It should not — the preview is generated from the same layout as the PDF. Re-open the read-back tab in Resume check to see the exact text screening software receives.',
      '"I cleared my browser data and my resumes are gone." Local-first storage was cleared with everything else. Restore your Settings backup if you made one — and make one now.',
      '"The Job Saver extension does not see this page." It reads a page only when you click Save, and some sites block extensions. Select the advert text first, or copy it into Job match instead.',
      '"Is it really free?" Yes — builder, PDF/text downloads, tracker and contacts are free, and the starter templates plus the Test Sprint sample question need no account at all. The full template library, Word downloads, hosted AI help and Test Sprint career papers (guess-and-check practice or timed mocks) are free with a sign-in while Premium launches. No watermarks, PDF downloads are never paywalled, and no trial that turns into a subscription.',
    ],
    tip: 'Still stuck after this guide? The privacy page explains exactly what leaves your device, and Settings shows your sync and storage status at a glance.',
    links: [
      { to: '/applications', label: 'Open the tracker' },
      { to: '/settings', label: 'Check Settings' },
    ],
    keywords: ['help', 'problem', 'fix', 'not working', 'gone', 'disappeared', 'free', 'extension'],
  },
];

/** Every-token match over the whole section, so "follow up whatsapp" works. */
export function filterGuideSections(query: string): GuideSection[] {
  const tokens = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!tokens.length) return GUIDE_SECTIONS;
  return GUIDE_SECTIONS.filter((section) => {
    const haystack = [
      section.title,
      section.summary,
      section.tip ?? '',
      section.keywords.join(' '),
      section.steps.join(' '),
      section.links.map((link) => link.label).join(' '),
    ]
      .join(' ')
      .toLowerCase();
    return tokens.every((token) => haystack.includes(token));
  });
}
