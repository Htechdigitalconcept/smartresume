import { useMemo } from 'react';
import { Callout, Spinner } from '@/components/ui/card';
import { PAPER_SIZES } from '@/lib/layout/types';
import type { Resume } from '@/lib/model/schema';
import { buildDocument, type DocumentModel, type SourceRef } from '@/lib/templates/document';
import { cn } from '@/lib/utils';
import { PageSvg } from './page-svg';
import { useLayout } from './use-layout';

/** All pages of a document, scaled to the container width. */
export function DocumentPreview({
  model,
  design,
  onPick,
  className,
}: {
  model: DocumentModel;
  design: Resume['design'];
  onPick?: (ref: SourceRef) => void;
  className?: string;
}) {
  const { layout, error } = useLayout(model, design);
  if (!layout) {
    const paper = PAPER_SIZES[design.paperSize];
    return (
      <div className={cn('grid place-items-center rounded-sm bg-white shadow-pop', className)} style={{ aspectRatio: `${paper.width} / ${paper.height}` }}>
        {error ? <Callout tone="error">{error}</Callout> : <Spinner label="Preparing preview…" />}
      </div>
    );
  }
  return (
    <div className={cn('space-y-4', className)}>
      {error && <Callout tone="error">{error}</Callout>}
      {layout.missingGlyphs.length > 0 && (
        <Callout tone="warning">
          The selected font cannot draw: {layout.missingGlyphs.slice(0, 12).join(' ')}. Try the Noto Sans font, or remove those characters.
        </Callout>
      )}
      {layout.pages.map((page, i) => (
        <figure key={i}>
          <PageSvg
            layout={layout}
            page={page}
            label={`Preview of page ${i + 1} of ${layout.pages.length}`}
            onPick={onPick}
            className="rounded-sm shadow-pop"
          />
          {layout.pages.length > 1 && (
            <figcaption className="mt-1.5 text-center text-xs text-slate-500">
              Page {i + 1} of {layout.pages.length}
            </figcaption>
          )}
        </figure>
      ))}
    </div>
  );
}

export function ResumePreview({ resume, onPick, className }: { resume: Resume; onPick?: (ref: SourceRef) => void; className?: string }) {
  const model = useMemo(() => buildDocument(resume), [resume]);
  return <DocumentPreview model={model} design={resume.design} onPick={onPick} className={className} />;
}

/** First page only, for cards and the template gallery. */
export function ResumeThumbnail({ resume, className }: { resume: Resume; className?: string }) {
  const model = useMemo(() => buildDocument(resume), [resume]);
  const { layout } = useLayout(model, resume.design, 0);
  const paper = PAPER_SIZES[resume.design.paperSize];
  return (
    <div className={cn('overflow-hidden bg-white', className)} style={{ aspectRatio: `${paper.width} / ${paper.height}` }}>
      {layout ? <PageSvg layout={layout} page={layout.pages[0]!} /> : <div className="h-full w-full animate-pulse bg-slate-100" />}
    </div>
  );
}
