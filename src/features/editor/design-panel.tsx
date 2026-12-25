import { Check, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Field, Range, Select } from '@/components/ui/form';
import { usePremiumGate } from '@/hooks/use-premium-gate';
import { FONT_FAMILIES, SELECTABLE_FONTS } from '@/lib/fonts/catalog';
import { formatDate } from '@/lib/model/dates';
import { DATE_FORMATS, type DesignSettings, type FontId, type TemplateId } from '@/lib/model/schema';
import { designForTemplate, TEMPLATE_CATEGORIES, TEMPLATE_LIST, TEMPLATES } from '@/lib/templates/registry';
import { templateImage } from '@/lib/templates/images';
import { cn } from '@/lib/utils';

export const ACCENT_COLORS = ['#2563eb', '#1e3a8a', '#0f766e', '#15803d', '#7c3aed', '#9d174d', '#b91c1c', '#b45309', '#334155', '#111827'];

export function TemplatePicker({ value, onSelect, className }: { value: TemplateId; onSelect: (id: TemplateId) => void; className?: string }) {
  const premiumGate = usePremiumGate();
  return (
    <div role="radiogroup" aria-label="Template" className={cn('space-y-5', className)}>
      {TEMPLATE_CATEGORIES.map((category) => (
        <div key={category}>
          <h3 className="mb-2 text-xs font-semibold tracking-wide text-slate-500 uppercase">{category}</h3>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {TEMPLATE_LIST.filter((t) => t.category === category).map((template) => {
        const selected = template.id === value;
        return (
          <button
            key={template.id}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => {
              if (!premiumGate(template.premium)) onSelect(template.id);
            }}
            className="group text-left"
          >
            <span
              className={cn(
                'relative block overflow-hidden rounded-lg border bg-white transition',
                selected ? 'border-brand-500 ring-3 ring-brand-500/20' : 'border-slate-200 group-hover:border-slate-300 group-hover:shadow-card',
              )}
            >
              <img src={templateImage(template.id)} alt="" loading="lazy" width={300} height={424} className="h-auto w-full" />
              {template.premium && (
                <span className="absolute top-1.5 left-1.5 inline-flex items-center gap-1 rounded-full bg-amber-100 px-1.5 py-0.5 text-[9px] font-bold tracking-wide text-amber-800 uppercase shadow-card">
                  <Sparkles className="size-2.5" aria-hidden /> Premium
                </span>
              )}
              {selected && (
                <span className="absolute top-1.5 right-1.5 grid grid-cols-1 size-5 place-items-center rounded-full bg-brand-600 text-white">
                  <Check className="size-3.5" aria-hidden />
                </span>
              )}
            </span>
            <span className="mt-1.5 block truncate text-xs font-medium text-slate-700">{template.name}</span>
          </button>
            );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

export function DesignPanel({ design, onChange }: { design: DesignSettings; onChange: (patch: Partial<DesignSettings>) => void }) {
  const template = TEMPLATES[design.templateId];
  return (
    <div className="space-y-6">
      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-slate-900">Template</h2>
        <TemplatePicker value={design.templateId} onSelect={(id) => onChange(designForTemplate(id, design))} />
        <p className="text-xs text-slate-500">
          {template.description} <span className="text-slate-600">ATS: {template.atsNote}</span>
        </p>
      </section>

      <section className="space-y-4">
        <h2 className="text-sm font-semibold text-slate-900">Typography</h2>
        <Field label="Font" hint={FONT_FAMILIES[design.fontId].note}>
          {(a11y) => (
            <Select {...a11y} value={design.fontId} onChange={(e) => onChange({ fontId: e.target.value as FontId })}>
              {SELECTABLE_FONTS.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.label} ({f.category === 'serif' ? 'serif' : 'sans-serif'})
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Range label="Text size" value={design.fontSize} min={8.5} max={12} step={0.25} format={(v) => `${v} pt`} onValue={(fontSize) => onChange({ fontSize })} />
        <Range label="Line spacing" value={design.lineHeight} min={1.15} max={1.6} step={0.01} format={(v) => v.toFixed(2)} onValue={(lineHeight) => onChange({ lineHeight })} />
        <Range
          label="Space between sections"
          value={design.sectionSpacing}
          min={0.5}
          max={2}
          step={0.1}
          format={(v) => `${Math.round(v * 100)}%`}
          onValue={(sectionSpacing) => onChange({ sectionSpacing: Math.round(sectionSpacing * 10) / 10 })}
        />
        <Range label="Page margins" value={design.marginMm} min={10} max={25} step={1} format={(v) => `${v} mm`} onValue={(marginMm) => onChange({ marginMm })} />
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-slate-900">Accent colour</h2>
        <div className="flex flex-wrap items-center gap-2">
          {ACCENT_COLORS.map((color) => (
            <button
              key={color}
              type="button"
              aria-label={`Accent ${color}`}
              aria-pressed={design.accentColor.toLowerCase() === color}
              onClick={() => onChange({ accentColor: color })}
              className={cn('size-7 rounded-full border-2 border-white shadow-sm ring-1 ring-slate-200', design.accentColor.toLowerCase() === color && 'ring-2 ring-slate-900')}
              style={{ backgroundColor: color }}
            />
          ))}
          <label className="flex items-center gap-1.5 text-xs text-slate-600">
            <input type="color" value={design.accentColor} onChange={(e) => onChange({ accentColor: e.target.value })} className="size-7 cursor-pointer rounded border-0 bg-transparent p-0" />
            Custom
          </label>
        </div>
      </section>

      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label="Paper size">
          {(a11y) => (
            <Select {...a11y} value={design.paperSize} onChange={(e) => onChange({ paperSize: e.target.value as DesignSettings['paperSize'] })}>
              <option value="a4">A4 (most countries)</option>
              <option value="letter">US Letter</option>
            </Select>
          )}
        </Field>
        <Field label="Date format">
          {(a11y) => (
            <Select {...a11y} value={design.dateFormat} onChange={(e) => onChange({ dateFormat: e.target.value as DesignSettings['dateFormat'] })}>
              {DATE_FORMATS.map((format) => (
                <option key={format} value={format}>
                  {formatDate('2024-03', format)}
                </option>
              ))}
            </Select>
          )}
        </Field>
      </section>

      <Button size="sm" variant="ghost" onClick={() => onChange(designForTemplate(design.templateId, design))}>
        Reset to template defaults
      </Button>
    </div>
  );
}
