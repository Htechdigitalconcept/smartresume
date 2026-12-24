import { ArrowDown, ArrowUp, BookmarkPlus, LibraryBig, MessagesSquare, Plus, Sparkles, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ClipboardEvent, type KeyboardEvent } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Textarea, Input } from '@/components/ui/form';
import { Dialog } from '@/components/ui/overlay';
import { useStored } from '@/hooks/use-stored';
import { addToBank, searchBank } from '@/lib/writing/bullet-bank';
import { loadPreferences, savePreferences } from '@/lib/storage/settings';
import { errorMessage } from '@/lib/utils';
import { bullet as newBullet } from '@/lib/model/factory';
import { BULLET_PATTERN } from '@/lib/import/types';
import { assessBullet, summarizeBullets, BULLET_LEVEL_LABEL, type BulletLevel } from '@/lib/writing/bullet-strength';
import type { Bullet } from '@/lib/model/schema';
import { move } from './actions';

const LEVEL_DOT: Record<BulletLevel, string> = {
  empty: 'bg-slate-300',
  weak: 'bg-rose-400',
  developing: 'bg-amber-400',
  strong: 'bg-emerald-500',
};

export function BulletList({
  bullets,
  onChange,
  onImprove,
  onCoach,
  label = 'Achievements and responsibilities',
  placeholder = 'e.g. Reduced report preparation time from 3 days to 4 hours by automating reconciliations',
}: {
  bullets: Bullet[];
  onChange: (bullets: Bullet[]) => void;
  onImprove?: (bulletId?: string) => void;
  onCoach?: () => void;
  label?: string;
  placeholder?: string;
}) {
  const refs = useRef(new Map<string, HTMLDivElement>());
  const [focusId, setFocusId] = useState<string | null>(null);
  const [bankOpen, setBankOpen] = useState(false);
  const [bankQuery, setBankQuery] = useState('');
  const preferences = useStored(['settings'], loadPreferences);
  const bank = useMemo(() => preferences.data?.bulletBank ?? [], [preferences.data]);
  const summary = summarizeBullets(bullets.map((b) => b.text));
  useEffect(() => {
    if (!focusId) return;
    refs.current.get(focusId)?.querySelector('textarea')?.focus();
  }, [focusId, bullets.length]);

  const set = (index: number, text: string) => onChange(bullets.map((b, i) => (i === index ? { ...b, text } : b)));
  const insert = (index: number, texts: string[]) => {
    const added = texts.map((t) => newBullet(t));
    onChange([...bullets.slice(0, index), ...added, ...bullets.slice(index)]);
    setFocusId(added.at(-1)!.id);
  };
  const saveToBank = (text: string) => {
    void (async () => {
      try {
        const current = await loadPreferences();
        const result = addToBank(current.bulletBank, text);
        if (!result.added) {
          toast.info('That bullet is already in your Bullet Bank.');
          return;
        }
        await savePreferences({ ...current, bulletBank: result.bank });
        toast.success('Saved to your Bullet Bank.');
      } catch (error) {
        toast.error(errorMessage(error));
      }
    })();
  };
  const insertFromBank = (text: string) => {
    const at = focusId ? bullets.findIndex((b) => b.id === focusId) : -1;
    insert(at >= 0 ? at + 1 : bullets.length, [text]);
    setBankOpen(false);
  };
  const remove = (index: number) => {
    onChange(bullets.filter((_, i) => i !== index));
    setFocusId(bullets[index - 1]?.id ?? null);
  };
  const reorder = (index: number, delta: number) => {
    const next = [...bullets];
    move(next, index, index + delta);
    onChange(next);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>, index: number) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      if (bullets[index]!.text.trim()) insert(index + 1, ['']);
    } else if (event.key === 'Backspace' && !bullets[index]!.text && bullets.length > 1) {
      event.preventDefault();
      remove(index);
    }
  };

  // Pasting a list creates one bullet per line.
  const onPaste = (event: ClipboardEvent<HTMLTextAreaElement>, index: number) => {
    const lines = event.clipboardData
      .getData('text')
      .split(/\r?\n/)
      .map((l) => l.replace(BULLET_PATTERN, '').trim())
      .filter(Boolean);
    if (lines.length < 2) return;
    event.preventDefault();
    const current = bullets[index]!;
    const added = lines.slice(current.text ? 0 : 1).map((t) => newBullet(t));
    const head = current.text ? current : { ...current, text: lines[0]! };
    onChange([...bullets.slice(0, index), head, ...added, ...bullets.slice(index + 1)]);
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5">
        <span className="min-w-0 text-[13px] font-medium text-slate-700">
          {label}
          {summary.total > 0 && (
            <span className="ml-2 text-[11px] font-normal text-slate-400" aria-label={`Bullet strength: ${summary.label}`}>
              {summary.label}
            </span>
          )}
        </span>
        <Button size="sm" variant="ghost" onClick={() => setBankOpen(true)}>
          <LibraryBig className="text-brand-600" /> From Bullet Bank
        </Button>
        {onImprove && bullets.some((b) => b.text.trim()) && (
          <Button size="sm" variant="secondary" onClick={() => onImprove()}>
            <Sparkles /> Improve all
          </Button>
        )}
      </div>
      {bullets.map((b, i) => {
        const assessment = assessBullet(b.text);
        const showHint = assessment.hint && (assessment.level === 'weak' || focusId === b.id);
        return (
        <div
          key={b.id}
          ref={(el) => {
            if (el) refs.current.set(b.id, el);
            else refs.current.delete(b.id);
          }}
          className="group flex flex-wrap items-start gap-1.5"
        >
          <span
            aria-hidden
            title={assessment.level === 'empty' ? undefined : `${BULLET_LEVEL_LABEL[assessment.level]}${assessment.hint ? ` — ${assessment.hint}` : ''}`}
            className={`mt-3.5 size-1.5 shrink-0 rounded-full ${LEVEL_DOT[assessment.level]}`}
          />
          <div className="min-w-0 flex-[1_1_10rem]">
          <Textarea
            aria-label={`Bullet ${i + 1}`}
            rows={1}
            value={b.text}
            placeholder={i === 0 ? placeholder : ''}
            onChange={(e) => set(i, e.target.value.replace(/\n/g, ' '))}
            onFocus={() => setFocusId(b.id)}
            onKeyDown={(e) => onKeyDown(e, i)}
            onPaste={(e) => onPaste(e, i)}
            className="min-h-9 w-full resize-none"
          />
          {showHint && <p className="mt-1 text-[11px] leading-snug text-amber-700">{assessment.hint}</p>}
          </div>
          <div className="ml-auto flex shrink-0 flex-wrap justify-end sm:flex-nowrap">
            {onImprove && (
              <Button variant="ghost" size="icon-sm" aria-label={`Improve bullet ${i + 1}`} disabled={!b.text.trim()} onClick={() => onImprove(b.id)}>
                <Sparkles className="text-brand-600" />
              </Button>
            )}
            <Button variant="ghost" size="icon-sm" aria-label={`Save bullet ${i + 1} to Bullet Bank`} title="Save to Bullet Bank" disabled={!b.text.trim()} onClick={() => saveToBank(b.text)}>
              <BookmarkPlus className="text-brand-600" />
            </Button>
            <Button variant="ghost" size="icon-sm" className="hidden sm:inline-flex" aria-label={`Move bullet ${i + 1} up`} disabled={i === 0} onClick={() => reorder(i, -1)}>
              <ArrowUp />
            </Button>
            <Button variant="ghost" size="icon-sm" className="hidden sm:inline-flex" aria-label={`Move bullet ${i + 1} down`} disabled={i === bullets.length - 1} onClick={() => reorder(i, 1)}>
              <ArrowDown />
            </Button>
            <Button variant="ghost" size="icon-sm" aria-label={`Delete bullet ${i + 1}`} onClick={() => remove(i)}>
              <Trash2 />
            </Button>
          </div>
        </div>
        );
      })}
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="ghost" onClick={() => insert(bullets.length, [''])}>
          <Plus /> Add bullet
        </Button>
        {onCoach && (
          <Button size="sm" variant="ghost" onClick={onCoach}>
            <MessagesSquare className="text-brand-600" /> Help me write these
          </Button>
        )}
      </div>

      <Dialog
        open={bankOpen}
        onOpenChange={setBankOpen}
        title="Insert from Bullet Bank"
        description="Click a banked bullet to insert it here, then tailor the numbers and wording to this role."
      >
        <div className="space-y-3">
          <Input aria-label="Search your Bullet Bank" value={bankQuery} onChange={(e) => setBankQuery(e.target.value)} placeholder="Search your banked bullets…" />
          {searchBank(bank, bankQuery).length === 0 ? (
            <p className="py-4 text-center text-sm text-slate-500">
              {bank.length === 0 ? 'Your bank is empty — use the bookmark button on any bullet to save it here.' : 'Nothing matches that search.'}
            </p>
          ) : (
            <ul className="max-h-80 space-y-1.5 overflow-y-auto pr-1">
              {searchBank(bank, bankQuery).map((entry) => (
                <li key={entry.id}>
                  <button
                    type="button"
                    onClick={() => insertFromBank(entry.text)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-left text-[13px] text-slate-700 transition hover:border-brand-300 hover:bg-brand-50"
                  >
                    {entry.text}
                    {entry.category && <span className="mt-0.5 block text-[11px] font-medium text-brand-700">{entry.category}</span>}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Dialog>
    </div>
  );
}
