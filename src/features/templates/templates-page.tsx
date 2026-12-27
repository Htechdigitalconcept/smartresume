import { Sparkles } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Badge, Card, PageHeader } from '@/components/ui/card';
import { useDocumentTitle } from '@/hooks/use-media-query';
import { usePremiumGate } from '@/hooks/use-premium-gate';
import type { TemplateId } from '@/lib/model/schema';
import { templateImage } from '@/lib/templates/images';
import { TEMPLATE_CATEGORIES, TEMPLATE_LIST, type TemplateCategory } from '@/lib/templates/registry';
import { cn } from '@/lib/utils';
import { NewResumeDialog } from '../dashboard/new-resume';

type Filter = TemplateCategory | 'All';

export function TemplatesPage() {
  useDocumentTitle('Templates');
  const [chosen, setChosen] = useState<TemplateId | null>(null);
  const [filter, setFilter] = useState<Filter>('All');
  const premiumGate = usePremiumGate();

  const counts = useMemo(() => {
    const map = new Map<Filter, number>([['All', TEMPLATE_LIST.length]]);
    for (const category of TEMPLATE_CATEGORIES) {
      map.set(category, TEMPLATE_LIST.filter((t) => t.category === category).length);
    }
    return map;
  }, []);

  const visible = filter === 'All' ? TEMPLATE_LIST : TEMPLATE_LIST.filter((t) => t.category === filter);

  return (
    <>
      <PageHeader
        title="Templates"
        description={`All ${TEMPLATE_LIST.length} templates are single-column with real, selectable text — the safest structure for applicant tracking systems. Switch any time without retyping. Every design is Premium (gold badge) — free with a free sign-in while Premium launches.`}
      />
      <div className="mb-5 flex flex-wrap gap-2" role="group" aria-label="Template category">
        {(['All', ...TEMPLATE_CATEGORIES] as Filter[]).map((category) => (
          <button
            key={category}
            type="button"
            aria-pressed={filter === category}
            onClick={() => setFilter(category)}
            className={cn(
              'rounded-full px-3.5 py-1.5 text-[13px] font-semibold transition-colors',
              filter === category ? 'bg-brand-600 text-white' : 'border border-slate-200 bg-white text-slate-600 hover:border-brand-300 hover:text-brand-700',
            )}
          >
            {category === 'All' ? 'All templates' : category} <span className="opacity-70">({counts.get(category)})</span>
          </button>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {visible.map((template) => (
          <Card key={template.id} className="flex flex-col overflow-hidden">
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
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-semibold">{template.name}</h2>
                {template.premium && (
                  <Badge tone="amber">
                    <Sparkles className="size-3" aria-hidden /> Premium
                  </Badge>
                )}
              </div>
              <p className="text-[13px] text-slate-500">{template.description}</p>
              <div className="flex flex-wrap gap-1">
                <Badge tone="brand">{template.category}</Badge>
                {template.bestFor.map((b) => (
                  <Badge key={b}>{b}</Badge>
                ))}
              </div>
              <p className="text-xs text-slate-500">ATS: {template.atsNote}</p>
              <Button
                variant="secondary"
                size="sm"
                className="mt-auto"
                onClick={() => {
                  if (!premiumGate(template.premium)) setChosen(template.id);
                }}
              >
                Use this template
              </Button>
            </div>
          </Card>
        ))}
      </div>
      <NewResumeDialog open={chosen !== null} onOpenChange={(open) => !open && setChosen(null)} template={chosen ?? 'modern'} />
    </>
  );
}
