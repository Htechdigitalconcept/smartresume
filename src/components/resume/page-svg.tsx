import { memo, type MouseEvent } from 'react';
import type { LayoutPage, LayoutResult } from '@/lib/layout/types';
import type { SourceRef } from '@/lib/templates/document';
import { cn } from '@/lib/utils';
import { cssFamily } from './use-layout';

/** One page of the layout as SVG: the same operations the PDF draws. */
export const PageSvg = memo(function PageSvg({
  layout,
  page,
  label,
  onPick,
  className,
}: {
  layout: LayoutResult;
  page: LayoutPage;
  label?: string;
  onPick?: (ref: SourceRef) => void;
  className?: string;
}) {
  const pick = (event: MouseEvent<SVGSVGElement>) => {
    const target = (event.target as SVGElement).closest('[data-section]');
    if (target && onPick) {
      onPick({ sectionId: target.getAttribute('data-section')!, itemId: target.getAttribute('data-item') ?? undefined });
    }
  };
  return (
    <svg
      viewBox={`0 0 ${layout.pageWidth} ${layout.pageHeight}`}
      className={cn('resume-page block h-auto w-full bg-white', className)}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      onClick={onPick ? pick : undefined}
    >
      {page.ops.map((op, i) => {
        if (op.type === 'rect') return <rect key={i} x={op.x} y={op.y} width={op.w} height={op.h} fill={op.color} />;
        if (op.type === 'line') {
          return <line key={i} x1={op.x1} y1={op.y1} x2={op.x2} y2={op.y2} stroke={op.color} strokeWidth={op.width} />;
        }
        return (
          <text
            key={i}
            x={op.x}
            y={op.y}
            fill={op.color}
            fontSize={op.size}
            fontFamily={cssFamily(op.face)}
            letterSpacing={op.tracking || undefined}
            textLength={!op.tracking && !op.mark && op.width > 0 && op.text.length > 1 ? op.width : undefined}
            data-section={onPick ? op.ref?.sectionId : undefined}
            data-item={onPick ? op.ref?.itemId : undefined}
            className={onPick && op.ref ? 'cursor-pointer' : undefined}
          >
            {op.text}
          </text>
        );
      })}
    </svg>
  );
});
