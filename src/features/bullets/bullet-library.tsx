import { Bookmark, Check, ChevronDown, Copy, LibraryBig, Search, Sparkles, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Badge, Card, CardBody, CardHeader } from '@/components/ui/card';
import { Input } from '@/components/ui/form';
import {
  buildBulletLibrary,
  bulletLibraryCategories,
  filterBulletLibrary,
  type BulletLibraryEntry,
} from '@/lib/writing/bullet-library';
import { normalize } from '@/lib/writing/bullet-bank';
import { assessBullet, BULLET_LEVEL_LABEL, type BulletLevel } from '@/lib/writing/bullet-strength';
import { cn, plural } from '@/lib/utils';

/** Built once from the example library; the data is static between app updates. */
const LIBRARY = buildBulletLibrary();
const PAGE_SIZE = 40;

const LEVEL_DOT: Record<BulletLevel, string> = {
  empty: 'bg-slate-300',
  weak: 'bg-rose-400',
  developing: 'bg-amber-400',
  strong: 'bg-emerald-500',
};

interface BulletLibraryProps {
  /** Normalized bullet texts already in the user's bank (switches Save to "In your bank"). */
  bankedTexts: ReadonlySet<string>;
  onSave: (entry: BulletLibraryEntry) => void;
}

export function BulletLibrary({ bankedTexts, onSave }: BulletLibraryProps) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const categories = useMemo(() => bulletLibraryCategories(LIBRARY), []);
  const shown = useMemo(() => filterBulletLibrary(LIBRARY, { query, category }), [query, category]);
  const visible = shown.slice(0, visibleCount);
  const filtered = query.trim() !== '' || category !== 'All';

  const onQuery = (value: string) => {
    setQuery(value);
    setVisibleCount(PAGE_SIZE);
  };

  const onCategory = (next: string) => {
    setCategory(next);
    setVisibleCount(PAGE_SIZE);
  };

  const clearFilters = () => {
    setQuery('');
    setCategory('All');
    setVisibleCount(PAGE_SIZE);
  };

  const copy = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      toast.success('Bullet copied — paste it into any resume, then swap in your own numbers.');
    } catch {
      window.prompt('Copy this bullet:', value);
    }
  };

  return (
    <Card>
      <CardHeader
        icon={LibraryBig}
        title="Bullet library"
        description={`Every strong bullet from the ${plural(LIBRARY.length, 'example bullet')} in the example resumes — copy it, save it to your bank, then make the numbers yours.`}
      />
      <CardBody className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex min-w-0 flex-1 items-center gap-2 sm:max-w-md">
            <Search className="size-4 shrink-0 text-slate-400" aria-hidden />
            <Input
              aria-label="Search library bullets"
              value={query}
              onChange={(e) => onQuery(e.target.value)}
              placeholder="Search by word, role or skill — e.g. reconciliation, Solidity"
            />
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by category">
          <LibraryChip active={category === 'All'} label="All" count={LIBRARY.length} onClick={() => onCategory('All')} />
          {categories.map((c) => (
            <LibraryChip key={c.name} active={category === c.name} label={c.name} count={c.count} onClick={() => onCategory(c.name)} />
          ))}
        </div>
        <p className="text-[13px] text-slate-500">
          Showing {shown.length} of {LIBRARY.length} bullet examples
          {filtered && (
            <button type="button" className="ml-2 font-medium text-brand-700 hover:underline" onClick={clearFilters}>
              Clear filters
            </button>
          )}
        </p>

        {shown.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 px-4 py-10 text-center">
            <p className="text-sm text-slate-600">
              No library bullets match{query.trim() ? ` “${query.trim()}”` : ''}{category !== 'All' ? ` in ${category}` : ''}.
            </p>
            <Button size="sm" variant="secondary" className="mt-3" onClick={clearFilters}>
              <X /> Clear filters
            </Button>
          </div>
        ) : (
          <>
            <ul className="space-y-2">
              {visible.map((entry) => {
                const assessment = assessBullet(entry.text);
                const banked = bankedTexts.has(normalize(entry.text));
                return (
                  <li key={entry.id} className="flex items-start gap-2 rounded-lg border border-slate-200 p-3">
                    <span className={`mt-2 size-1.5 shrink-0 rounded-full ${LEVEL_DOT[assessment.level]}`} title={BULLET_LEVEL_LABEL[assessment.level]} aria-hidden />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm text-slate-800">{entry.text}</p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        <Badge tone={assessment.level === 'strong' ? 'green' : assessment.level === 'weak' ? 'red' : 'amber'}>
                          {BULLET_LEVEL_LABEL[assessment.level]}
                        </Badge>
                        {assessment.level === 'strong' && (
                          <Badge tone="amber">
                            <Sparkles className="size-3" aria-hidden /> Premium
                          </Badge>
                        )}
                        <Badge tone="brand">{entry.role}</Badge>
                        <span className="text-xs text-slate-400">
                          {entry.jobTitle} ·{' '}
                          <Link to={`/examples/${entry.exampleId}`} className="font-medium text-brand-700 hover:underline">
                            View full example
                          </Link>
                        </span>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <Button size="icon-sm" variant="ghost" aria-label="Copy bullet" onClick={() => void copy(entry.text)}>
                        <Copy />
                      </Button>
                      {banked ? (
                        <Button size="sm" variant="ghost" disabled aria-label="Already in your bank">
                          <Check /> In your bank
                        </Button>
                      ) : (
                        <Button size="sm" variant="secondary" onClick={() => onSave(entry)}>
                          <Bookmark /> Save
                        </Button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
            {visibleCount < shown.length && (
              <div className="pt-1 text-center">
                <Button size="sm" variant="secondary" onClick={() => setVisibleCount((n) => n + PAGE_SIZE)}>
                  <ChevronDown /> Show more bullets ({shown.length - visibleCount} left)
                </Button>
              </div>
            )}
          </>
        )}
      </CardBody>
    </Card>
  );
}

function LibraryChip({ active, label, count, onClick }: { active: boolean; label: string; count: number; onClick: () => void }) {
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
