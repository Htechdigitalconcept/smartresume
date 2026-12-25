import { Sparkles } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Badge, Card, PageHeader } from '@/components/ui/card';
import { useDocumentTitle } from '@/hooks/use-media-query';
import type { TemplateId } from '@/lib/model/schema';
import { templateImage } from '@/lib/templates/images';
import { TEMPLATE_LIST } from '@/lib/templates/registry';
import { NewResumeDialog } from '../dashboard/new-resume';

export function TemplatesPage() {
  useDocumentTitle('Templates');
  const [chosen, setChosen] = useState<TemplateId | null>(null);
  return (
    <>
      <PageHeader
        title="Templates"
        description={`All ${TEMPLATE_LIST.length} templates are single-column with real, selectable text — the safest structure for applicant tracking systems. Switch any time without retyping. Premium designs carry a gold badge.`}
      />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {TEMPLATE_LIST.map((template) => (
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
                {template.bestFor.map((b) => (
                  <Badge key={b}>{b}</Badge>
                ))}
              </div>
              <p className="text-xs text-slate-500">ATS: {template.atsNote}</p>
              <Button variant="secondary" size="sm" className="mt-auto" onClick={() => setChosen(template.id)}>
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
