import type { ReactNode } from 'react';
import { Link } from 'react-router';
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

export function TermsPage() {
  useDocumentTitle('Terms of Use · SmartResume');
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        title="Terms of Use"
        description="The rules for using SmartResume, in plain language. Last updated: December 2026."
      />

      <Section title="What SmartResume is">
        <p>
          SmartResume is a free CV maker and job-search workspace: build a resume, check how hiring software parses it, tailor a
          copy for each job, and track your applications. The core tools are free to use. Features may be added, improved or
          changed over time.
        </p>
      </Section>

      <Section title="Accounts are optional">
        <p>
          You can use SmartResume without an account — your work stays in this browser. Signing in is free and adds cloud backup,
          sync across devices, premium templates and Test Sprint papers. If you create an account, keep your email and password safe: you are
          responsible for activity under your account. Signing in with Google is also subject to Google's own terms. You can sign
          out or delete your cloud copy at any time in Settings.
        </p>
      </Section>

      <Section title="Your content is yours">
        <p>
          The resumes, letters and notes you create belong to you. They are stored on your device by default. If you turn on cloud
          sync, copies are stored with the sync provider under your account, only so they can follow you across devices. We do not
          sell your content and we do not use it for advertising. See the{' '}
          <Link to="/privacy" className="font-medium text-brand-700 hover:underline">
            Privacy page
          </Link>{' '}
          for how your data is handled.
        </p>
      </Section>

      <Section title="Be accurate">
        <p>
          You are responsible for the truthfulness of what you put on a CV or send to an employer. Tools that reword your
          experience cannot invent qualifications for you — please do not use SmartResume to claim degrees, jobs or skills you do
          not have. Employers may verify details, and misrepresentation is on you, not on the tool.
        </p>
      </Section>

      <Section title="Acceptable use">
        <p>
          Please use SmartResume fairly: do not try to break, overload or disrupt the service; do not abuse the built-in AI
          features beyond reasonable personal use (fair-use limits may apply); do not impersonate other people or upload someone
          else's private information without their permission; and do not use the service for anything unlawful. Accounts or
          access may be limited if a service is being abused.
        </p>
      </Section>

      <Section title="AI features">
        <p>
          AI drafting and proofreading features produce suggestions, not finished truth. Read everything before you send it —
          wording, facts and tone are your responsibility. When you use an AI feature with a provider you configure yourself, the
          text you send is processed under that provider's terms. The built-in AI follows the same rule: it helps you say what you
          already did, more clearly.
        </p>
      </Section>

      <Section title="No guarantees about outcomes">
        <p>
          Resume checks and parse previews are estimates of how some hiring systems may read your document. No tool can guarantee
          that your CV passes every system, or that you will be interviewed or hired — those decisions belong to employers. Use
          the checks to remove avoidable blockers, not as a promise.
        </p>
      </Section>

      <Section title="Paid features, if they come">
        <p>
          The core tools are free. Optional paid extras may be introduced in future; if they are, the price will always be shown
          clearly before you pay, and cancelling stops future charges. Paid plans will be announced openly, never switched on as a
          surprise.
        </p>
      </Section>

      <Section title="Availability">
        <p>
          SmartResume is provided "as is", without warranties of any kind. Features may change or be discontinued. Your documents
          live on your device (and in your synced copy if you enabled it), so export a backup if you need one — clearing your
          browser data removes everything stored locally.
        </p>
      </Section>

      <Section title="Changes to these terms">
        <p>
          If these terms change, the updated version will be posted on this page with a new date. Continuing to use SmartResume
          after a change means you accept the updated terms.
        </p>
      </Section>

      <Section title="Questions">
        <p>
          SmartResume is built by{' '}
          <a href="https://htechdc.vercel.app/" target="_blank" rel="noopener noreferrer" className="font-medium text-brand-700 hover:underline">
            Htech
          </a>
          . If anything here is unclear, or something in the app has misbehaved, use “Report a problem” in the footer.
        </p>
      </Section>
    </div>
  );
}
