import type { ReactNode } from 'react';
import { PageHeader } from '@/components/ui/card';
import { useDocumentTitle } from '@/hooks/use-media-query';

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="text-base font-semibold text-slate-900">{title}</h2>
      <div className="mt-1.5 space-y-2 text-sm leading-relaxed text-slate-600">{children}</div>
    </section>
  );
}

export function PrivacyPage() {
  useDocumentTitle('Privacy · SmartResume');
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        title="Privacy"
        description="How SmartResume handles your data, in plain language. Last updated: December 2026."
      />

      <Section title="Your work stays on your device">
        <p>
          SmartResume is local-first. Your resumes, jobs, cover letters and settings are stored in this browser's storage
          (IndexedDB) on your own device — not on a SmartResume server. There is no SmartResume account holding your resume
          content unless you sign in for cloud sync. Signing in is free (Google, or email & password) and recommended: your work
          is then backed up and available on every device, and Premium templates, Word downloads, hosted AI help and Test Sprint papers unlock. You can also use the app entirely
          without an account.
        </p>
      </Section>

      <Section title="Backups and exports happen only when you ask">
        <p>
          Downloading a PDF, Word document or backup file is always something you trigger explicitly, and the file goes
          wherever you choose to save it. Your files are never uploaded in the background.
        </p>
      </Section>

      <Section title="AI features (only when you use them)">
        <p>
          Some features (tailoring, proofreading, interview prep) can use an AI provider you configure yourself, with your own
          API key stored only in this browser — kept only until the tab closes unless you explicitly choose “Remember the key
          on this device” in Settings. When you press an AI button, the text needed for that request is sent to that
          provider (for example Google Gemini), which processes it under its own terms.
        </p>
        <p>
          The site may also offer a <strong>built-in AI</strong> run by the site itself. It needs a free sign-in (it is a
          Premium perk while Premium launches), the app names the company that processes your text before anything is sent,
          and the site's server keeps only request counts per account — never your text. If you never use AI, the built-in
          rule-based assistant still works and nothing is sent anywhere.
        </p>
      </Section>

      <Section title="Job links you paste">
        <p>
          When you paste a job posting link, the site's server fetches that page for you and returns the readable text, so
          the page itself is read by the hosting provider — it sees the link address, but not your device or your documents.
          Fetching is rate-limited and blocks private network addresses. The extracted text stays in your browser unless
          you then choose to send it to an AI feature above.
        </p>
      </Section>

      <Section title="Support messages, reviews and welcome email">
        <p>
          A message sent through the <strong>support form</strong> in Settings is stored in the site's database so the owner
          can read it and reply to your email address; only the owner can see these messages. A <strong>review</strong> you
          submit when signed in is shown publicly on the homepage with the name and rating you gave it — don't put private
          details in it. When email sending is configured, new accounts receive a <strong>welcome email</strong> at the
          address they signed up with, sent through the site's mail server; your address is never sold or used for
          advertising.
        </p>
      </Section>

      <Section title="Job Saver browser extension">
        <p>
          The optional SmartResume Job Saver extension reads a job page only when you click its Save button — never in the
          background. It takes the page title, link and advert text (your selection first, then the page's description or main
          text) and opens SmartResume with them filled in, at the app address you chose in its Settings (smartresumes.vercel.app by
          default). The extension's developers receive none of this, and it contains no analytics.
        </p>
      </Section>

      <Section title="Optional cloud sync">
        <p>
          Sync is off unless you turn it on in Settings → Cloud sync and sign in with Google or an email-and-password account (free). We
          recommend it: your resumes, letters and tracker are then backed up and follow you across devices. When it is on,
          the data needed to sync moves between your devices via that provider, under your control of that account.
        </p>
      </Section>

      <Section title="Cookies, tracking and install counts">
        <p>
          SmartResume sets no tracking cookies, runs no advertising and includes no third-party trackers — in the app or in
          the Job Saver extension. The one exception: when this deployment has cloud sync switched on, it counts installs
          anonymously so the site owner knows roughly how many people use it. A random ID is stored in this browser on your
          device and reported to the deployment's database with the dates first and last seen (at most daily). The same ID
          also counts anonymous daily traffic: which area of the app was opened (for example templates or the editor — never
          the exact page address) and how many page views that was, so the owner can see rough usage trends. The ID
          carries no name, email or CV content, and it is linked to your sync account only when you sign in. Clearing this
          site's data removes the ID.
        </p>
      </Section>

      <Section title="Your control">
        <p>
          You can delete resumes, jobs and letters at any time inside the app, and export a backup before you clear your
          browser data. Because storage is local to this browser profile, clearing this site's data in your browser removes
          everything SmartResume has stored locally — export a backup first if you need it.
        </p>
      </Section>

      <Section title="Questions">
        <p>
          SmartResume is built by{' '}
          <a href="https://htechdc.vercel.app/" target="_blank" rel="noopener noreferrer" className="font-medium text-brand-700 hover:underline">
            Htech
          </a>
          . If this policy changes, the updated version will be posted on this page with a new date.
        </p>
      </Section>
    </div>
  );
}
