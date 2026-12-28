import {
  BookOpenText,
  Bookmark,
  BriefcaseBusiness,
  ChevronDown,
  Compass,
  FileUp,
  GraduationCap,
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
import { Callout, Card, CardBody, CardHeader, EmptyState, PageHeader, PremiumBadge } from '@/components/ui/card';
import { Input } from '@/components/ui/form';
import { useDocumentTitle } from '@/hooks/use-media-query';
import { cn } from '@/lib/utils';
import { filterGuideSections, GUIDE_SECTIONS, type GuideSection } from '@/lib/guide/content';
import { TEMPLATE_LIST } from '@/lib/templates/registry';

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
  'test-sprint': GraduationCap,
  'share-export': Share2,
  'settings-ai': Settings,
  'privacy-backup': ShieldCheck,
  faq: LifeBuoy,
};

/** The section open when the guide first loads (and after clearing a search). */
const FIRST_SECTION_ID = GUIDE_SECTIONS[0]?.id ?? null;

const premiumTemplateCount = TEMPLATE_LIST.filter((template) => template.premium).length;
const starterCount = TEMPLATE_LIST.filter((template) => !template.premium).length;

/** Everything in the core toolkit that needs no sign-in and carries no Premium badge. */
const FREE_FEATURES = [
  'Resume builder & editor — sections, live preview, version history',
  'Fonts & colours',
  '50 example resumes',
  'Import CV — PDF, Word, text, photo, LinkedIn or paste',
  'Resume check — ATS guidance, Parse Vision, PDF read-back, spelling',
  'Job Match & tailoring; cover letters; interview prep',
  'Bullet Bank & Library tools — save, search, copy, insert',
  'Application tracker, contacts, follow-up messages & Apply Kit',
  'Nigerian PAYE checker; Job Saver browser extension',
  'Downloads (PDF/text), share links, backup/restore & offline use',
  'Free account & cloud sync',
  'Optional AI — your own API key (BYOK) or the offline rule-based assistant',
  `${starterCount} starter template designs (of ${TEMPLATE_LIST.length}) — free for everyone, no sign-in needed`,
  'Test Sprint free sample question',
];

/** The only items badged Premium in the app (gold Sparkles badge). */
const PREMIUM_FEATURES = [
  premiumTemplateCount === TEMPLATE_LIST.length
    ? `All ${TEMPLATE_LIST.length} template designs`
    : `${premiumTemplateCount} premium template designs (of ${TEMPLATE_LIST.length})`,
  'Word (.docx) downloads',
  'Hosted built-in AI on monthly credits — proofreading, writing help, coaching and one-click CV + cover-letter tailoring',
  'Drafting a first CV by conversation (voice or typing)',
  'Full Test Sprint papers — career-specific Guess & check and timed mocks',
];

export function GuidePage() {
  useDocumentTitle('User guide · SmartResume');
  const [query, setQuery] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(FIRST_SECTION_ID);
  const sections = useMemo(() => filterGuideSections(query), [query]);
  const searching = query.trim().length > 0;

  // Accordion: exactly one section open at a time (or none).
  const toggle = (id: string) => setExpandedId((current) => (current === id ? null : id));

  // Searching jumps straight to the first match, opened.
  const handleSearch = (value: string) => {
    setQuery(value);
    setExpandedId(filterGuideSections(value)[0]?.id ?? null);
  };

  const clearSearch = () => {
    setQuery('');
    setExpandedId(FIRST_SECTION_ID);
  };

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <PageHeader
        title="User guide"
        description="Every feature, in the order a job search actually flows: build your resume, check it, tailor it, track the job, apply, prepare. Search for what you need — core tools are free, and Premium perks unlock with a free sign-in."
        actions={
          <Button asChild>
            <Link to="/dashboard">Your resumes</Link>
          </Button>
        }
      />

      <Card>
        <CardHeader
          title="Free vs Premium"
          description="The core job-search toolkit is free. Only the items below carry the gold Premium badge."
        />
        <CardBody>
          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Free</h3>
              <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-slate-600">
                {FREE_FEATURES.map((feature) => (
                  <li key={feature}>{feature}</li>
                ))}
              </ul>
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Premium</h3>
              <ul className="mt-2 space-y-2">
                {PREMIUM_FEATURES.map((feature) => (
                  <li key={feature} className="flex items-start gap-2 text-sm leading-relaxed text-slate-600">
                    <PremiumBadge className="mt-0.5 shrink-0" />
                    <span>{feature}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
          <p className="mt-4 text-xs leading-relaxed text-slate-500">
            Premium templates and full Test Sprint papers are free with a sign-in when accounts are on. Strong-bullet
            Premium badges are a quality tag and filter, not a lock — those bullets stay usable either way.
          </p>
        </CardBody>
      </Card>

      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" aria-hidden />
        <Input
          value={query}
          onChange={(event) => handleSearch(event.target.value)}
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
            onClick={() => setExpandedId(section.id)}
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
            <Button variant="secondary" onClick={clearSearch}>
              Clear search
            </Button>
          }
        >
          Try fewer words — for example “follow up” instead of a full sentence.
        </EmptyState>
      ) : (
        <div className="space-y-4">
          {sections.map((section) => (
            <GuideCard
              key={section.id}
              section={section}
              open={expandedId === section.id}
              onToggle={() => toggle(section.id)}
            />
          ))}
        </div>
      )}

      <Callout tone="info" title="New here? Start at the top">
        The quick-start section is the whole method: build from a template or import, make every bullet an
        achievement with a number, run Resume check, tailor a copy per job, and track everything until the offer.
        {GUIDE_SECTIONS.length > 0 && ' Fifteen short sections. A free sign-in syncs your work across devices.'}
      </Callout>
    </div>
  );
}

function GuideCard({ section, open, onToggle }: { section: GuideSection; open: boolean; onToggle: () => void }) {
  const Icon = ICONS[section.id];
  const titleId = `${section.id}-title`;
  const panelId = `${section.id}-panel`;
  return (
    <section id={section.id} className="scroll-mt-24">
      <Card>
        <div className="flex items-start gap-2.5 px-4 py-3.5 sm:px-5">
          <Icon className="mt-0.5 size-4 shrink-0 text-brand-600" aria-hidden />
          <div className="min-w-0 flex-1">
            <h2 className="text-[15px] font-semibold text-slate-900">
              <button
                type="button"
                id={titleId}
                aria-expanded={open}
                aria-controls={panelId}
                onClick={onToggle}
                className="flex w-full items-center justify-between gap-2 text-left"
              >
                <span>{section.title}</span>
                <ChevronDown
                  aria-hidden
                  className={cn('size-4 shrink-0 text-slate-400 transition-transform', open && 'rotate-180')}
                />
              </button>
            </h2>
            <p className="mt-0.5 text-[13px] text-slate-500">{section.summary}</p>
          </div>
        </div>
        {open && (
          <CardBody id={panelId} role="region" aria-labelledby={titleId} className="space-y-4 border-t border-slate-100">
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
        )}
      </Card>
    </section>
  );
}
