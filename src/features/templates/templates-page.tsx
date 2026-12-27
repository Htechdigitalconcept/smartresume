import { useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Badge, Card, PageHeader, PremiumBadge } from '@/components/ui/card';
import { useDocumentTitle } from '@/hooks/use-media-query';
import { usePremiumGate } from '@/hooks/use-premium-gate';
import { useStored } from '@/hooks/use-stored';
import type { TemplateId } from '@/lib/model/schema';
import { listResumes } from '@/lib/storage/repo';
import { templateImage } from '@/lib/templates/images';
import { recommendTemplates } from '@/lib/templates/recommend';
import { TEMPLATE_CATEGORIES, TEMPLATE_LIST, type TemplateCategory, type TemplateDefinition } from '@/lib/templates/registry';
import { cn } from '@/lib/utils';
import { NewResumeDialog } from '../dashboard/new-resume';

type View = 'For you' | 'Free' | TemplateCategory | 'All';

export function TemplatesPage() {
  useDocumentTitle('Templates');
  const [chosen, setChosen] = useState<TemplateId | null>(null);
  const [view, setView] = useState<View>('For you');
  const premiumGate = usePremiumGate();
  const topRef = useRef<HTMLDivElement>(null);

  // Behaviour signal: the templates this user already keeps in their resumes.
  const { data: resumes } = useStored(['resumes'], listResumes);
  const recommendations = useMemo(
    () =>
      recommendTemplates(
        (resumes ?? []).map((resume) => ({ templateId: resume.design.templateId, updatedAt: resume.updatedAt })),
      ),
    [resumes],
  );

  const starterCount = TEMPLATE_LIST.filter((t) => !t.premium).length;

  const counts = useMemo(() => {
    const map = new Map<string, number>([
      ['For you', recommendations.templates.length],
      ['Free', starterCount],
      ['All', TEMPLATE_LIST.length],
    ]);
    for (const category of TEMPLATE_CATEGORIES) {
      map.set(category, TEMPLATE_LIST.filter((t) => t.category === category).length);
    }
    return map;
  }, [recommendations, starterCount]);

  const visible =
    view === 'For you'
      ? recommendations.templates
      : view === 'Free'
        ? TEMPLATE_LIST.filter((t) => !t.premium)
        : view === 'All'
          ? TEMPLATE_LIST
          : TEMPLATE_LIST.filter((t) => t.category === view);

  const heading =
    view === 'For you'
      ? recommendations.personalized
        ? 'Recommended for you'
        : 'Start with a shortlist'
      : view === 'Free'
        ? 'Free templates'
        : view === 'All'
          ? 'All templates'
          : view;
  const subheading =
    view === 'For you'
      ? recommendations.personalized
        ? `Based on the templates in your resumes${recommendations.topCategory ? ` — you lean on ${recommendations.topCategory} designs` : ''}. Pick a family above, or see the whole library.`
        : 'Our strongest starting points — two from each family. Once you build with a template, this list adapts to you.'
      : view === 'Free'
        ? 'Starter designs anyone can use — no account or sign-in needed.'
        : view === 'All'
          ? `Every one of the ${TEMPLATE_LIST.length} templates in one place — ${starterCount} starters are free, the rest carry the gold sparkle badge.`
          : `${counts.get(view)} templates in this family.`;

  const seeAll = () => {
    setView('All');
    try {
      topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch {
      // Scrolling is a nicety; never let it break the view switch.
    }
  };

  return (
    <>
      <PageHeader
        title="Templates"
        description={`${TEMPLATE_LIST.length} single-column templates with real, selectable text — the safest structure for applicant tracking systems. Switch any time without retyping. ${starterCount} starter designs are free for everyone, no sign-in needed. The rest are Premium (gold sparkle badge) — free with a free sign-in while Premium launches.`}
      />
      <div ref={topRef}>
        <div className="mb-5 flex flex-wrap gap-2" role="group" aria-label="Template category">
          {(['For you', 'Free', ...TEMPLATE_CATEGORIES, 'All'] as View[]).map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={view === option}
              onClick={() => setView(option)}
              className={cn(
                'rounded-full px-3.5 py-1.5 text-[13px] font-semibold transition-colors',
                view === option ? 'bg-brand-600 text-white' : 'border border-slate-200 bg-white text-slate-600 hover:border-brand-300 hover:text-brand-700',
              )}
            >
              {option === 'All' ? 'All templates' : option === 'Free' ? 'Free only' : option} <span className="opacity-70">({counts.get(option)})</span>
            </button>
          ))}
        </div>
        <div className="mb-4">
          <h2 className="text-base font-semibold">{heading}</h2>
          <p className="mt-0.5 text-[13px] text-slate-500">{subheading}</p>
        </div>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {visible.map((template) => (
          <TemplateCard
            key={template.id}
            template={template}
            showUsedBadge={view === 'For you' && recommendations.usedIds.has(template.id)}
            onUse={() => {
              if (!premiumGate(template.premium)) setChosen(template.id);
            }}
          />
        ))}
      </div>
      {view === 'For you' && (
        <div className="mt-8 text-center">
          <p className="mb-3 text-[13px] text-slate-500">
            Showing {visible.length} of {TEMPLATE_LIST.length} templates
          </p>
          <Button variant="secondary" onClick={seeAll}>
            See all {TEMPLATE_LIST.length} templates
          </Button>
        </div>
      )}
      <NewResumeDialog open={chosen !== null} onOpenChange={(open) => !open && setChosen(null)} template={chosen ?? undefined} />
    </>
  );
}

function TemplateCard({
  template,
  showUsedBadge,
  onUse,
}: {
  template: TemplateDefinition;
  showUsedBadge: boolean;
  onUse: () => void;
}) {
  return (
    <Card className="flex flex-col overflow-hidden">
      <div className="border-b border-slate-100 bg-slate-100 p-4">
        <img
          src={templateImage(template.id)}
          alt={`${template.name} template with a sample resume`}
          loading="lazy"
          width={300}
          height={424}
          className="mx-auto h-auto w-full max-w-64 rounded-sm shadow-card"
        />
      </div>
      <div className="flex flex-1 flex-col gap-2 p-3.5">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-sm font-semibold">{template.name}</h3>
          {template.premium && (
            <PremiumBadge />
          )}
          {showUsedBadge && <Badge tone="brand">In your resumes</Badge>}
        </div>
        <p className="text-[13px] text-slate-500">{template.description}</p>
        <div className="flex flex-wrap gap-1">
          <Badge tone="brand">{template.category}</Badge>
          {template.bestFor.map((b) => (
            <Badge key={b}>{b}</Badge>
          ))}
        </div>
        <p className="text-xs text-slate-500">ATS: {template.atsNote}</p>
        <Button variant="secondary" size="sm" className="mt-auto" onClick={onUse}>
          Use this template
        </Button>
      </div>
    </Card>
  );
}
