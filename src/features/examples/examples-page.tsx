import { AlertTriangle, BookOpenText, ChevronDown, Copy, FileEdit, Search, X } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Badge, Callout, Card, CardBody, CardHeader, PageHeader } from '@/components/ui/card';
import { Input, Select } from '@/components/ui/form';
import { useDocumentTitle } from '@/hooks/use-media-query';
import {
  buildExampleResume,
  exampleCategories,
  filterExamples,
  EXAMPLES,
  type ExampleResume,
  type ExampleSort,
} from '@/lib/examples/library';
import { examplePath } from '@/lib/seo/example-pages';
import { usePremiumGate } from '@/hooks/use-premium-gate';
import { TEMPLATE_LIST } from '@/lib/templates/registry';
import { createAndSaveResume, logActivity } from '@/lib/storage/repo';
import { cn, errorMessage, plural } from '@/lib/utils';

export function ExamplesPage() {
  useDocumentTitle('Example resumes');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All');
  const [sort, setSort] = useState<ExampleSort>('featured');
  const [openId, setOpenId] = useState<string | null>(null);
  const navigate = useNavigate();
  const premiumGate = usePremiumGate();

  const categories = exampleCategories(EXAMPLES);
  const shown = filterExamples(EXAMPLES, { query, category, sort });
  const filtered = query.trim() !== '' || category !== 'All' || sort !== 'featured';
  const clearFilters = () => {
    setQuery('');
    setCategory('All');
    setSort('featured');
  };

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success('Copied — edit it with your own details before using it.');
    } catch {
      toast.error('Copy did not work in this browser.');
    }
  };

  const start = async (example: ExampleResume) => {
    const template = TEMPLATE_LIST.find((t) => t.id === (example.templateId ?? 'modern'));
    if (premiumGate(template?.premium)) return;
    try {
      const saved = await createAndSaveResume(buildExampleResume(example), `Started from the ${example.role} example`);
      await logActivity('create', `Started a resume from the ${example.role} example`, saved.id);
      toast.success('Example draft created. Replace every detail with your own.');
      await navigate(`/resumes/${saved.id}`);
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  return (
    <>
      <PageHeader
        title="Example resumes"
        description="Real examples of strong summaries, bullets and skills — study the form, then make it yours."
      />
      <Callout tone="warning" title="Examples teach the form — they are not your facts" className="mb-4">
        Every number and achievement below is illustrative. Rewrite them with your own experience before you apply; submitting someone
        else's details word-for-word will hurt you.
      </Callout>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="flex min-w-0 flex-1 items-center gap-2 sm:max-w-md">
          <Search className="size-4 shrink-0 text-slate-400" aria-hidden />
          <Input
            aria-label="Search examples"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by role or skill, e.g. Excel or Solidity"
          />
        </div>
        <Select aria-label="Sort examples" value={sort} onChange={(e) => setSort(e.target.value as ExampleSort)} className="w-44 shrink-0">
          <option value="featured">Featured order</option>
          <option value="az">Role A–Z</option>
          <option value="skills">Most skills</option>
          <option value="bullets">Most bullets</option>
        </Select>
      </div>
      <div className="mb-3 flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter by category">
        <CategoryChip active={category === 'All'} label="All" count={EXAMPLES.length} onClick={() => setCategory('All')} />
        {categories.map((c) => (
          <CategoryChip key={c.name} active={category === c.name} label={c.name} count={c.count} onClick={() => setCategory(c.name)} />
        ))}
      </div>
      <p className="mb-4 text-[13px] text-slate-500">
        Showing {shown.length} of {EXAMPLES.length} examples
        {filtered && (
          <button type="button" className="ml-2 font-medium text-brand-700 hover:underline" onClick={clearFilters}>
            Clear filters
          </button>
        )}
      </p>
      {shown.length === 0 && (
        <div className="mb-4 rounded-xl border border-dashed border-slate-300 bg-white px-4 py-10 text-center">
          <p className="text-sm text-slate-600">
            No examples match{query.trim() ? ` “${query.trim()}”` : ''}
            {category !== 'All' ? ` in ${category}` : ''}.
          </p>
          <Button size="sm" variant="secondary" className="mt-3" onClick={clearFilters}>
            <X /> Clear filters
          </Button>
        </div>
      )}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {shown.map((example) => {
          const open = openId === example.id;
          const bulletCount = example.experience.reduce((n, e) => n + e.bullets.length, 0);
          return (
            <Card key={example.id}>
              <CardHeader
                icon={BookOpenText}
                title={
                  <Link to={examplePath(example)} className="text-slate-900 hover:text-brand-700 hover:underline">
                    {example.role}
                  </Link>
                }
                description={`${example.category} · ${plural(bulletCount, 'example bullet')} · ${plural(example.skills.length, 'skill')}`}
                action={<Badge tone="green">Template</Badge>}
              />
              <CardBody className="space-y-3">
                <p className={`text-sm leading-relaxed text-slate-600 ${open ? '' : 'line-clamp-3'}`}>{example.summary}</p>
                <div className="flex flex-wrap gap-1.5">
                  {example.skills.slice(0, 6).map((s) => (
                    <Badge key={s}>{s}</Badge>
                  ))}
                  {example.skills.length > 6 && <Badge tone="neutral">+{example.skills.length - 6} more</Badge>}
                </div>
                {open && <ExampleDetail example={example} onCopy={copy} />}
                <div className="flex flex-wrap gap-2 pt-1">
                  <Button variant="primary" size="sm" onClick={() => void start(example)}>
                    <FileEdit /> Start from this example
                  </Button>
                  <Button size="sm" variant="ghost" aria-expanded={open} onClick={() => setOpenId(open ? null : example.id)}>
                    <ChevronDown className={open ? 'transition-transform' : '-rotate-90 transition-transform'} aria-hidden />
                    {open ? 'Hide example' : 'View example'}
                  </Button>
                </div>
              </CardBody>
            </Card>
          );
        })}
      </div>
    </>
  );
}

function CategoryChip({ active, label, count, onClick }: { active: boolean; label: string; count: number; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        'rounded-full border px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors',
        active
          ? 'border-brand-600 bg-brand-600 text-white'
          : 'border-slate-200 bg-white text-slate-700 hover:border-brand-300 hover:text-brand-700',
      )}
    >
      {label} <span className={active ? 'text-brand-100' : 'text-slate-400'}>({count})</span>
    </button>
  );
}

function ExampleDetail({ example, onCopy }: { example: ExampleResume; onCopy: (text: string) => void }) {
  return (
    <div className="space-y-4 border-t border-slate-100 pt-3">
      <div>
        <h3 className="mb-1.5 text-[13px] font-semibold text-slate-900">Professional summary</h3>
        <p className="text-sm leading-relaxed text-slate-600">{example.summary}</p>
        <Button size="sm" variant="ghost" className="mt-1" onClick={() => void onCopy(example.summary)}>
          <Copy /> Copy summary
        </Button>
      </div>
      {example.experience.map((entry) => (
        <div key={entry.title}>
          <h3 className="mb-1.5 flex items-center gap-1.5 text-[13px] font-semibold text-slate-900">
            <AlertTriangle className="size-3.5 text-amber-500" aria-hidden /> {entry.title} — example bullets
          </h3>
          <ul className="space-y-1.5">
            {entry.bullets.map((text) => (
              <li key={text} className="flex items-start gap-2 rounded-lg bg-slate-50 px-3 py-2">
                <span aria-hidden className="mt-2 size-1.5 shrink-0 rounded-full bg-brand-500" />
                <span className="min-w-0 flex-1 text-[13px] leading-relaxed text-slate-700">{text}</span>
                <Button size="icon-sm" variant="ghost" aria-label="Copy this bullet" onClick={() => void onCopy(text)}>
                  <Copy />
                </Button>
              </li>
            ))}
          </ul>
        </div>
      ))}
      <div>
        <h3 className="mb-1.5 text-[13px] font-semibold text-slate-900">Skills line</h3>
        <div className="flex flex-wrap gap-1.5">
          {example.skills.map((s) => (
            <Badge key={s} tone="green">{s}</Badge>
          ))}
        </div>
      </div>
    </div>
  );
}
