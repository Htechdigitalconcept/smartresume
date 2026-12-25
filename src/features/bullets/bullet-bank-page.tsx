import { Bookmark, Copy, LibraryBig, Plus, Search, Sparkles, Trash2 } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Badge, Callout, Card, CardBody, CardHeader, EmptyState, PageHeader, Spinner } from '@/components/ui/card';
import { Field, Input, Textarea } from '@/components/ui/form';
import { useDocumentTitle } from '@/hooks/use-media-query';
import { useStored } from '@/hooks/use-stored';
import { BulletLibrary } from '@/features/bullets/bullet-library';
import { addToBank, bankCategories, normalize, removeFromBank, searchBank, suggestFromResumes } from '@/lib/writing/bullet-bank';
import type { BulletLibraryEntry } from '@/lib/writing/bullet-library';
import { assessBullet, BULLET_LEVEL_LABEL, type BulletLevel } from '@/lib/writing/bullet-strength';
import { listResumes } from '@/lib/storage/repo';
import { loadPreferences, savePreferences, type BulletBankEntry } from '@/lib/storage/settings';
import { cn, errorMessage } from '@/lib/utils';

const LEVEL_DOT: Record<BulletLevel, string> = {
  empty: 'bg-slate-300',
  weak: 'bg-rose-400',
  developing: 'bg-amber-400',
  strong: 'bg-emerald-500',
};

const CATEGORY_SUGGESTIONS = [
  'Leadership',
  'Teamwork',
  'Technical skills',
  'Finance & records',
  'Sales',
  'Customer service',
  'Teaching & training',
  'Operations',
  'Data & reporting',
  'Administration',
];

export function BulletBankPage() {
  useDocumentTitle('Bullet Bank · SmartResume');
  const preferences = useStored(['settings'], loadPreferences);
  const resumes = useStored(['resumes'], listResumes);
  const bank = useMemo(() => preferences.data?.bulletBank ?? [], [preferences.data]);
  const [text, setText] = useState('');
  const [category, setCategory] = useState('');
  const [tags, setTags] = useState('');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('');
  const [premiumOnly, setPremiumOnly] = useState(false);
  const [tab, setTab] = useState<'bank' | 'library'>('bank');

  const suggestions = useMemo(() => suggestFromResumes(resumes.data ?? [], bank), [resumes.data, bank]);
  const categories = useMemo(() => bankCategories(bank), [bank]);
  const bankedTexts = useMemo(() => new Set(bank.map((e) => normalize(e.text))), [bank]);
  // Strong bullets (action verb + number + outcome) carry the Premium tag.
  const premiumCount = useMemo(() => bank.filter((e) => assessBullet(e.text).level === 'strong').length, [bank]);
  const visible = useMemo(() => {
    let found = searchBank(bank, query);
    if (filter) found = found.filter((e) => e.category === filter);
    if (premiumOnly) found = found.filter((e) => assessBullet(e.text).level === 'strong');
    return found;
  }, [bank, query, filter, premiumOnly]);

  const persist = async (next: BulletBankEntry[]) => {
    try {
      const current = await loadPreferences();
      await savePreferences({ ...current, bulletBank: next });
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  const save = async (value: string, cat = category, tagText = tags) => {
    const result = addToBank(bank, value, cat, tagText.split(','));
    if (!result.added) {
      toast.info('That bullet is already in your bank.');
      return;
    }
    await persist(result.bank);
    toast.success('Saved to your Bullet Bank.');
  };

  const saveLibraryBullet = async (entry: BulletLibraryEntry) => {
    const result = addToBank(bank, entry.text, entry.category, [entry.role]);
    if (!result.added) {
      toast.info('That bullet is already in your bank.');
      return;
    }
    await persist(result.bank);
    toast.success('Saved to your Bullet Bank — find it in the My Bullet Bank tab.');
  };

  const copy = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      toast.success('Bullet copied — paste it into any resume.');
    } catch {
      window.prompt('Copy this bullet:', value);
    }
  };

  if (preferences.loading) return <Spinner />;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Bullet Bank"
        description="Your master list of proven achievement lines, plus a library of bullets from the example resumes. Write each bullet once — action, number, result — then reuse and tailor it for every application instead of rewriting from memory."
      />

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="My Bullet Bank or Bullet Library">
        <TabButton active={tab === 'bank'} onClick={() => setTab('bank')}>
          <Bookmark className="size-4" aria-hidden /> My Bullet Bank ({bank.length})
        </TabButton>
        <TabButton active={tab === 'library'} onClick={() => setTab('library')}>
          <LibraryBig className="size-4" aria-hidden /> Bullet Library
        </TabButton>
      </div>

      {tab === 'bank' && (
        <>
      <Callout tone="info" title="How to use it">
        Harvest your strongest bullets below, save new ones as you write them, then insert them in the editor with “From Bullet Bank”.
        Tailor the wording to each job — a banked bullet is a starting point, not a stamp to paste everywhere.
      </Callout>

      <Card>
        <CardHeader icon={Bookmark} title="Add a bullet" description="Use the same recipe as a strong bullet: action verb + real figure + outcome." />
        <CardBody className="space-y-3">
          <Field label="Bullet">
            {(props) => (
              <Textarea {...props} rows={2} value={text} onChange={(e) => setText(e.target.value)} placeholder="e.g. Reduced monthly reconciliation time from 5 days to 1 day by rebuilding the workbook in Excel" />
            )}
          </Field>
          <datalist id="bullet-categories">
            {CATEGORY_SUGGESTIONS.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end">
            <Field label="Category (optional)">
              {(props) => <Input {...props} value={category} onChange={(e) => setCategory(e.target.value)} placeholder="e.g. Finance & records" list="bullet-categories" />}
            </Field>
            <Field label="Tags (optional, comma separated)">
              {(props) => <Input {...props} value={tags} onChange={(e) => setTags(e.target.value)} placeholder="e.g. Excel, reconciliation" />}
            </Field>
            <Button
              variant="primary"
              disabled={!text.trim()}
              onClick={() => {
                void save(text).then(() => {
                  setText('');
                  setTags('');
                });
              }}
            >
              <Plus /> Save to bank
            </Button>
          </div>
          {text.trim() && (
            <p className="text-xs text-slate-500">
              Strength: <span className="font-medium text-slate-700">{BULLET_LEVEL_LABEL[assessBullet(text).level]}</span>
              {assessBullet(text).hint ? ` — ${assessBullet(text).hint}` : ''}
            </p>
          )}
        </CardBody>
      </Card>

      {suggestions.length > 0 && (
        <Card>
          <CardHeader
            icon={Sparkles}
            title="Strong bullets from your resumes"
            description="These already read well and are not banked yet. One click keeps them for reuse."
          />
          <CardBody>
            <ul className="space-y-2">
              {suggestions.slice(0, 8).map((s) => (
                <li key={s.text} className="flex items-start gap-2 rounded-lg border border-slate-200 p-3">
                  <span className="mt-2 size-1.5 shrink-0 rounded-full bg-emerald-500" aria-hidden />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm text-slate-800">{s.text}</p>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5">
                      <Badge tone="amber">
                        <Sparkles className="size-3" aria-hidden /> Premium
                      </Badge>
                      <p className="text-xs text-slate-400">{s.context} · {s.sectionTitle}</p>
                    </div>
                  </div>
                  <Button size="sm" variant="secondary" onClick={() => void save(s.text, '', '')}>
                    <Bookmark /> Save
                  </Button>
                </li>
              ))}
            </ul>
          </CardBody>
        </Card>
      )}

      <Card>
        <CardHeader
          title={`Your bank (${bank.length})`}
          description="Saved on this device, included in backups, and available in every resume editor."
          action={
            bank.length > 0 ? (
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-slate-400" aria-hidden />
                <Input aria-label="Search your bank" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search bullets…" className="w-32 pl-8 sm:w-44" />
              </div>
            ) : undefined
          }
        />
        <CardBody className="space-y-3">
          {(categories.length > 1 || premiumCount > 0) && (
            <div className="flex flex-wrap gap-1.5">
              <FilterChip
                active={filter === '' && !premiumOnly}
                onClick={() => {
                  setFilter('');
                  setPremiumOnly(false);
                }}
              >
                All
              </FilterChip>
              {premiumCount > 0 && (
                <FilterChip active={premiumOnly} onClick={() => setPremiumOnly((v) => !v)}>
                  <Sparkles className="size-3" aria-hidden /> Premium ({premiumCount})
                </FilterChip>
              )}
              {categories.map((c) => (
                <FilterChip key={c} active={filter === c} onClick={() => setFilter(filter === c ? '' : c)}>{c}</FilterChip>
              ))}
            </div>
          )}
          {bank.length === 0 ? (
            <EmptyState icon={Bookmark} title="No banked bullets yet">
              Add your best achievement lines above, or save strong bullets already on your resumes. The editor's bookmark button banks a bullet in one click.
            </EmptyState>
          ) : visible.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-500">Nothing matches that search.</p>
          ) : (
            <ul className="space-y-2">
              {visible.map((entry) => {
                const assessment = assessBullet(entry.text);
                return (
                  <li key={entry.id} className="flex items-start gap-2 rounded-lg border border-slate-200 p-3">
                    <span className={`mt-2 size-1.5 shrink-0 rounded-full ${LEVEL_DOT[assessment.level]}`} title={BULLET_LEVEL_LABEL[assessment.level]} aria-hidden />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm text-slate-800">{entry.text}</p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        <Badge tone={assessment.level === 'strong' ? 'green' : assessment.level === 'weak' ? 'red' : 'amber'}>{BULLET_LEVEL_LABEL[assessment.level]}</Badge>
                        {assessment.level === 'strong' && (
                          <Badge tone="amber">
                            <Sparkles className="size-3" aria-hidden /> Premium
                          </Badge>
                        )}
                        {entry.category && <Badge tone="brand">{entry.category}</Badge>}
                        {entry.tags.map((t) => (
                          <Badge key={t} tone="neutral">{t}</Badge>
                        ))}
                      </div>
                    </div>
                    <div className="flex shrink-0 gap-1">
                      <Button size="icon-sm" variant="ghost" aria-label="Copy bullet" onClick={() => void copy(entry.text)}>
                        <Copy />
                      </Button>
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        aria-label="Remove from bank"
                        onClick={() => {
                          void persist(removeFromBank(bank, entry.id));
                          toast.success('Removed from your bank.');
                        }}
                      >
                        <Trash2 />
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </CardBody>
      </Card>
        </>
      )}

      {tab === 'library' && (
        <BulletLibrary bankedTexts={bankedTexts} onSave={(entry) => void saveLibraryBullet(entry)} />
      )}
    </div>
  );
}

function TabButton({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm font-medium whitespace-nowrap transition-colors',
        active
          ? 'border-brand-600 bg-brand-600 text-white'
          : 'border-slate-200 bg-white text-slate-700 hover:border-brand-300 hover:text-brand-700',
      )}
    >
      {children}
    </button>
  );
}

function FilterChip({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium ${active ? 'border-brand-500 bg-brand-50 text-brand-700' : 'border-slate-200 text-slate-600 hover:border-brand-300 hover:text-brand-700'}`}
    >
      {children}
    </button>
  );
}
