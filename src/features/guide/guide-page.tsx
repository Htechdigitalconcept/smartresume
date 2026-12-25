import {
  BookOpenText,
  Bookmark,
  BriefcaseBusiness,
  Compass,
  FileUp,
  LifeBuoy,
  Mail,
  MessageCircleQuestion,
  PencilLine,
  Rocket,
  ScanSearch,
  Search,
  Settings,
  Share2,
  ShieldCheck,
  Target,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import { Callout, Card, CardBody, CardHeader, EmptyState, PageHeader } from '@/components/ui/card';
import { Input } from '@/components/ui/form';
import { useDocumentTitle } from '@/hooks/use-media-query';
import { filterGuideSections, GUIDE_SECTIONS, type GuideSection } from '@/lib/guide/content';

type SectionId = GuideSection['id'];

const ICONS: Record<SectionId, LucideIcon> = {
  'quick-start': Rocket,
  build: PencilLine,
  examples: BookOpenText,
  bullets: Bookmark,
  import: FileUp,
  check: ScanSearch,
  match: Target,
  letters: Mail,
  tracker: BriefcaseBusiness,
  contacts: Users,
  interview: MessageCircleQuestion,
  'share-export': Share2,
  'settings-ai': Settings,
  'privacy-backup': ShieldCheck,
  faq: LifeBuoy,
};

export function GuidePage() {
  useDocumentTitle('User guide · SmartResume');
  const [query, setQuery] = useState('');
  const sections = useMemo(() => filterGuideSections(query), [query]);
  const searching = query.trim().length > 0;

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <PageHeader
        title="User guide"
        description="Every feature, in the order a job search actually flows: build your resume, check it, tailor it, track the job, apply, prepare. Search for what you need — everything here is free."
        actions={
          <Button asChild>
            <Link to="/">Your resumes</Link>
          </Button>
        }
      />

      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" aria-hidden />
        <Input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search the guide — try “board”, “ATS” or “backup”"
          aria-label="Search the guide"
          className="pl-9"
        />
      </div>

      <nav aria-label="Guide sections" className="flex flex-wrap gap-1.5">
        {sections.map((section) => (
          <a
            key={section.id}
            href={`#${section.id}`}
            className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 hover:border-brand-300 hover:text-brand-700"
          >
            {section.title}
          </a>
        ))}
      </nav>

      {searching && sections.length === 0 ? (
        <EmptyState
          icon={Compass}
          title="Nothing matches that search"
          action={
            <Button variant="secondary" onClick={() => setQuery('')}>
              Clear search
            </Button>
          }
        >
          Try fewer words — for example “follow up” instead of a full sentence.
        </EmptyState>
      ) : (
        <div className="space-y-4">
          {sections.map((section) => (
            <GuideCard key={section.id} section={section} />
          ))}
        </div>
      )}

      <Callout tone="info" title="New here? Start at the top">
        The quick-start section is the whole method: build from a template or import, make every bullet an
        achievement with a number, run Resume check, tailor a copy per job, and track everything until the offer.
        {GUIDE_SECTIONS.length > 0 && ' Fifteen short sections, no account needed.'}
      </Callout>
    </div>
  );
}

function GuideCard({ section }: { section: GuideSection }) {
  const Icon = ICONS[section.id];
  return (
    <section id={section.id} className="scroll-mt-24">
      <Card>
        <CardHeader icon={Icon} title={section.title} description={section.summary} />
        <CardBody className="space-y-4">
          <ol className="space-y-2.5">
            {section.steps.map((step, index) => (
              <li key={index} className="flex gap-2.5 text-sm leading-relaxed text-slate-600">
                <span
                  aria-hidden
                  className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-brand-50 text-[11px] font-semibold text-brand-700"
                >
                  {index + 1}
                </span>
                <span>{step}</span>
              </li>
            ))}
          </ol>
          {section.tip && (
            <Callout tone="info" title="Good to know">
              {section.tip}
            </Callout>
          )}
          <div className="flex flex-wrap gap-2">
            {section.links.map((link) => (
              <Button key={link.to + link.label} asChild size="sm" variant="secondary">
                <Link to={link.to}>{link.label}</Link>
              </Button>
            ))}
          </div>
        </CardBody>
      </Card>
    </section>
  );
}
