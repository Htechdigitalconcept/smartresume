import {
  ClipboardList,
  Cloud,
  Database,
  Download,
  LifeBuoy,
  Plus,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Upload,
  UserRound,
} from 'lucide-react';
import { memo, useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardBody, CardHeader, PageHeader } from '@/components/ui/card';
import { useConfirm } from '@/components/ui/confirm';
import { Field, Input, Select, Textarea } from '@/components/ui/form';
import { useDocumentTitle } from '@/hooks/use-media-query';
import { useSync } from '@/hooks/use-sync';
import { useStored } from '@/hooks/use-stored';
import { loadAiSettings } from '@/lib/ai/settings';
import { formatDate } from '@/lib/model/dates';
import { DATE_FORMATS } from '@/lib/model/schema';
import { loadPreferences, savePreferences, type Preferences } from '@/lib/storage/settings';
import { signOut } from '@/lib/sync/controller';
import { cn, debounce, errorMessage, plural, SUPPORT_URL } from '@/lib/utils';
import { ProfileForm } from '../editor/profile-form';
import { SupportForm } from '../support/support-form';
import { AiSettingsCard } from './ai-settings';
import { SyncCard } from './sync-card';

/** Skips re-rendering the contact form while only unrelated settings are being edited. */
const MemoProfileForm = memo(ProfileForm);

const TABS = [
  { id: 'ai', label: 'AI assistant', icon: Sparkles },
  { id: 'defaults', label: 'Defaults & contact', icon: SlidersHorizontal },
  { id: 'sync', label: 'Cloud sync', icon: Cloud },
  { id: 'data', label: 'Your data', icon: Database },
  { id: 'privacy', label: 'Privacy & help', icon: ShieldCheck },
] as const;
type TabId = (typeof TABS)[number]['id'];

/** Deep links like /settings#data open straight on that tab. */
function initialTab(): TabId {
  const hash = window.location.hash.replace(/^#(?:settings-)?/, '');
  return TABS.some((t) => t.id === hash) ? (hash as TabId) : 'ai';
}

function CardSkeleton() {
  return (
    <div aria-hidden className="rounded-xl border border-slate-200 bg-white p-5 shadow-card">
      <div className="h-4 w-44 animate-pulse rounded bg-slate-200" />
      <div className="mt-4 space-y-3">
        <div className="h-9 animate-pulse rounded bg-slate-100" />
        <div className="h-9 w-2/3 animate-pulse rounded bg-slate-100" />
      </div>
    </div>
  );
}

export function SettingsPage() {
  useDocumentTitle('Settings');
  // Bumped after a restore so the forms reload what is now stored.
  const [generation, setGeneration] = useState(0);
  const ai = useStored(['settings'], loadAiSettings, [generation]);
  const preferences = useStored(['settings'], loadPreferences, [generation]);
  const sync = useSync();
  const [active, setActive] = useState<TabId>(initialTab);
  const visibleTabs = TABS.filter((t) => t.id !== 'sync' || sync.enabled);
  const activeTab = visibleTabs.some((t) => t.id === active) ? active : 'ai';

  const onTabListKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const ids = visibleTabs.map((t) => t.id);
    const index = ids.indexOf(activeTab);
    let next: number | undefined;
    if (event.key === 'ArrowRight') next = (index + 1) % ids.length;
    else if (event.key === 'ArrowLeft') next = (index - 1 + ids.length) % ids.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = ids.length - 1;
    if (next === undefined) return;
    event.preventDefault();
    const id = ids[next];
    setActive(id);
    document.getElementById(`tab-${id}`)?.focus();
  };

  return (
    <>
      <PageHeader title="Settings" />
      <div className="mx-auto grid grid-cols-1 max-w-3xl gap-4 lg:mx-0">
        <div
          role="tablist"
          aria-label="Settings sections"
          onKeyDown={onTabListKeyDown}
          className="flex gap-2 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {visibleTabs.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              id={`tab-${id}`}
              role="tab"
              type="button"
              aria-selected={activeTab === id}
              aria-controls={`settings-${id}`}
              tabIndex={activeTab === id ? 0 : -1}
              onClick={() => setActive(id)}
              className={cn(
                'inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-[13px] font-medium shadow-xs transition-colors',
                activeTab === id
                  ? 'border-brand-600 bg-brand-600 text-white hover:bg-brand-700'
                  : 'border-slate-200 bg-white text-slate-700 hover:border-brand-300 hover:text-brand-700',
              )}
            >
              <Icon className="size-4" aria-hidden /> {label}
            </button>
          ))}
        </div>
        {/* Panels stay mounted while hidden, so half-typed forms survive a tab switch. */}
        <section id="settings-ai" role="tabpanel" aria-labelledby="tab-ai" hidden={activeTab !== 'ai'}>
          {ai.data ? <AiSettingsCard initial={ai.data} /> : <CardSkeleton />}
        </section>
        <section id="settings-defaults" role="tabpanel" aria-labelledby="tab-defaults" hidden={activeTab !== 'defaults'}>
          {preferences.data ? <PreferencesCard initial={preferences.data} /> : <CardSkeleton />}
        </section>
        {sync.enabled && (
          <section id="settings-sync" role="tabpanel" aria-labelledby="tab-sync" hidden={activeTab !== 'sync'}>
            <SyncCard />
          </section>
        )}
        <section id="settings-data" role="tabpanel" aria-labelledby="tab-data" hidden={activeTab !== 'data'}>
          <DataCard onRestored={() => setGeneration((g) => g + 1)} />
        </section>
        <section id="settings-privacy" role="tabpanel" aria-labelledby="tab-privacy" hidden={activeTab !== 'privacy'}>
          <div className="grid gap-4">
            <PrivacyCard />
            <HelpCard />
          </div>
        </section>
      </div>
    </>
  );
}

function PreferencesCard({ initial }: { initial: Preferences }) {
  const [value, setValue] = useState(initial);
  // Mirrors `value` synchronously, so rapid successive patches never merge into a stale copy.
  const latest = useRef(value);
  const [save] = useState(() => debounce((v: Preferences) => void savePreferences(v).catch((e) => toast.error(errorMessage(e))), 400));
  useEffect(() => () => save.flush(), [save]);
  const apply = useCallback(
    (next: Preferences) => {
      latest.current = next;
      setValue(next);
      save(next);
    },
    [save],
  );
  const patch = useCallback((p: Partial<Preferences>) => apply({ ...latest.current, ...p }), [apply]);
  const patchProfile = useCallback(
    (p: Partial<Preferences['profile']>) => apply({ ...latest.current, profile: { ...latest.current.profile, ...p } }),
    [apply],
  );
  const onAnswersChange = useCallback((applicationAnswers: Preferences['applicationAnswers']) => patch({ applicationAnswers }), [patch]);
  return (
    <div className="grid gap-4">
      <Card>
        <CardHeader icon={SlidersHorizontal} title="Defaults" description="Used for new resumes." />
        <CardBody className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Field label="Paper size">
            {(a11y) => (
              <Select {...a11y} value={value.paperSize} onChange={(e) => patch({ paperSize: e.target.value as Preferences['paperSize'] })}>
                <option value="a4">A4</option>
                <option value="letter">US Letter</option>
              </Select>
            )}
          </Field>
          <Field label="Date format">
            {(a11y) => (
              <Select {...a11y} value={value.dateFormat} onChange={(e) => patch({ dateFormat: e.target.value as Preferences['dateFormat'] })}>
                {DATE_FORMATS.map((f) => (
                  <option key={f} value={f}>
                    {formatDate('2024-03', f)}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Spelling">
            {(a11y) => (
              <Select {...a11y} value={value.spelling} onChange={(e) => patch({ spelling: e.target.value as Preferences['spelling'] })}>
                <option value="en-GB">British English</option>
                <option value="en-US">American English</option>
              </Select>
            )}
          </Field>
        </CardBody>
      </Card>
      <Card>
        <CardHeader icon={UserRound} title="Your contact details" description="Optional. Filled into new resumes so you type them once." />
        <CardBody>
          <MemoProfileForm profile={value.profile} onChange={patchProfile} />
        </CardBody>
      </Card>
      <AnswersCard answers={value.applicationAnswers} onChange={onAnswersChange} />
    </div>
  );
}

const ANSWER_PRESETS = ['Notice period', 'Salary expectation', 'NYSC status', 'Resumption date', 'Referees'];

const newAnswerId = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `a-${Date.now()}`);

const AnswersCard = memo(function AnswersCard({
  answers,
  onChange,
}: {
  answers: Preferences['applicationAnswers'];
  onChange: (next: Preferences['applicationAnswers']) => void;
}) {
  const update = (index: number, patch: Partial<(typeof answers)[number]>) =>
    onChange(answers.map((a, i) => (i === index ? { ...a, ...patch } : a)));
  const add = (question = '') => onChange([...answers, { id: newAnswerId(), question, answer: '' }]);
  const missing = ANSWER_PRESETS.filter((q) => !answers.some((a) => a.question.trim().toLowerCase() === q.toLowerCase()));

  return (
    <Card>
      <CardHeader
        icon={ClipboardList}
        title="Application answers"
        description="Answers you reuse on every form — notice period, salary expectation, NYSC status. They are added to your Apply Kit checklist."
      />
      <CardBody className="space-y-3">
        {answers.map((item, i) => (
          <div key={item.id || i} className="grid grid-cols-1 gap-2 rounded-lg border border-slate-100 p-3 sm:grid-cols-[minmax(0,16rem)_minmax(0,1fr)_auto]">
            <Input aria-label="Question" value={item.question} placeholder="e.g. Notice period" onChange={(e) => update(i, { question: e.target.value })} />
            <Textarea aria-label={`Answer to ${item.question || 'question'}`} rows={2} value={item.answer} placeholder="Your answer…" onChange={(e) => update(i, { answer: e.target.value })} />
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={`Delete answer ${i + 1}`}
              onClick={() => onChange(answers.filter((_, j) => j !== i))}
            >
              <Trash2 />
            </Button>
          </div>
        ))}
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="secondary" onClick={() => add()}>
            <Plus /> Add an answer
          </Button>
          {missing.map((q) => (
            <button key={q} type="button" onClick={() => add(q)} className="rounded-full border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:border-brand-300 hover:text-brand-700">
              + {q}
            </button>
          ))}
        </div>
      </CardBody>
    </Card>
  );
});

function DataCard({ onRestored }: { onRestored: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const confirm = useConfirm();
  const sync = useSync();
  const [usage, setUsage] = useState<{ used: number; persisted: boolean } | null>(null);
  const [mode, setMode] = useState<'merge' | 'replace'>('merge');

  useEffect(() => {
    void (async () => {
      if (!navigator.storage?.estimate) return;
      const [estimate, persisted] = await Promise.all([navigator.storage.estimate(), navigator.storage.persisted?.() ?? false]);
      setUsage({ used: estimate.usage ?? 0, persisted });
    })();
  }, []);

  const backup = async () => {
    // Loaded on demand: the backup graph (every storage schema) is only needed here.
    const { downloadBackup } = await import('./download-backup');
    const data = await downloadBackup();
    toast.success(`Backed up ${plural(data.resumes.length, 'resume')}`);
  };

  const restore = async (file: File | undefined) => {
    if (!file) return;
    // Refuse absurd files before reading/parsing them into memory.
    if (file.size > 25 * 1024 * 1024) {
      toast.error('That file is larger than 25 MB, so it cannot be a SmartResume backup.');
      return;
    }
    try {
      const { parseBackup, restoreBackup } = await import('@/lib/storage/backup');
      const data = parseBackup(await file.text());
      const stays = sync.email ? ' Documents already in your account are kept, and will be downloaded again.' : '';
      if (mode === 'replace' && !(await confirm({ title: 'Replace everything on this device?', description: `Current resumes, letters and jobs will be removed and replaced with the backup.${stays}`, confirmLabel: 'Replace', danger: true })))
        return;
      const summary = await restoreBackup(data, mode);
      onRestored();
      toast.success(`Restored ${plural(summary.resumes, 'resume')}, ${plural(summary.letters, 'letter')} and ${plural(summary.jobs, 'job')}${summary.skipped ? ` (${summary.skipped} already up to date)` : ''}.`);
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      if (input.current) input.current.value = '';
    }
  };

  const keep = async () => {
    const persisted = (await navigator.storage?.persist?.()) ?? false;
    setUsage((u) => u && { ...u, persisted });
    if (persisted) toast.success('This browser will keep your data.');
    else toast.info('The browser declined. Keep a backup file to be safe.');
  };

  const wipe = async () => {
    const cloud = sync.email ? ' You will be signed out. The copy in your account is kept.' : '';
    if (await confirm({ title: 'Delete all data on this device?', description: `Every resume, version, letter, job, setting and API key in this browser will be permanently removed. Download a backup first if you might need it.${cloud}`, confirmLabel: 'Delete everything', danger: true })) {
      // Signing out first stops other open tabs from downloading it all again.
      if (sync.email) await signOut();
      const { wipeAllData } = await import('@/lib/storage/backup');
      await wipeAllData();
      // Start afresh so nothing deleted lingers in memory.
      window.location.assign(import.meta.env.BASE_URL);
    }
  };

  return (
    <Card>
      <CardHeader
        icon={Database}
        title="Your data"
        description={sync.email ? 'Stored in this browser and synced to your account.' : 'Stored in this browser only. Clearing browser data removes it — keep a backup.'}
      />
      <CardBody className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="primary" onClick={() => void backup()}>
            <Download /> Download backup
          </Button>
          <input ref={input} type="file" accept="application/json,.json" className="sr-only" aria-label="Backup file" onChange={(e) => void restore(e.target.files?.[0])} />
          <Button onClick={() => input.current?.click()}>
            <Upload /> Restore from file
          </Button>
          <Select aria-label="Restore mode" value={mode} onChange={(e) => setMode(e.target.value as 'merge' | 'replace')} className="w-52">
            <option value="merge">Add to what is here</option>
            <option value="replace">Replace what is here</option>
          </Select>
        </div>
        <p className="text-xs text-slate-500">Backups include resumes, versions, letters, job descriptions and preferences — never API keys.</p>
        {usage && (
          <p className="text-xs text-slate-500">
            Using {(usage.used / 1024 / 1024).toFixed(1)} MB (including downloaded fonts).{' '}
            {usage.persisted ? (
              'Protected from automatic cleanup.'
            ) : (
              <button type="button" onClick={() => void keep()} className="font-medium text-brand-700 underline">
                Ask the browser not to clear it
              </button>
            )}
          </p>
        )}
        <div className="border-t border-slate-100 pt-3">
          <Button variant="ghost" className="text-rose-600 hover:bg-rose-50 hover:text-rose-700" onClick={() => void wipe()}>
            <Trash2 /> Delete all data
          </Button>
        </div>
      </CardBody>
    </Card>
  );
}

function PrivacyCard() {
  const sync = useSync();
  return (
    <Card>
      <CardHeader icon={ShieldCheck} title="Privacy" />
      <CardBody>
        <ul className="list-disc space-y-1.5 pl-5 text-[13px] text-slate-600">
          <li>
            {sync.enabled
              ? 'No advertising and no third-party trackers. A random anonymous install ID kept on this device (no personal details) is counted so we know roughly how many people use SmartResume — visits are counted by area of the app (never exact pages or content), and the ID links to your account only when you sign in. Signing in is free and recommended: it backs up your work across devices and unlocks Premium templates, Word downloads, hosted AI help and Test Sprint papers.'
              : 'No advertising or third-party trackers.'}
          </li>
          <li>
            Resumes, job descriptions and letters are stored in your browser.
            {sync.enabled && ' If you sign in, a copy is also kept in this site’s database.'}
          </li>
          <li>Imported files are read on your device; they are never uploaded.</li>
          <li>If you turn on AI, only the text needed for a task is sent to the provider you chose — not your name or contact details.</li>
        </ul>
      </CardBody>
    </Card>
  );
}

function HelpCard() {
  const sync = useSync();
  return (
    <Card>
      <CardHeader icon={LifeBuoy} title="Help & support" description="Stuck with something? Start with the guide, or tell us what broke." />
      <CardBody className="space-y-3">
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="secondary">
            <Link to="/guide">Open the user guide</Link>
          </Button>
          <Button asChild variant="outline">
            <a href={SUPPORT_URL} target="_blank" rel="noopener noreferrer">
              Report a problem
            </a>
          </Button>
        </div>
        <p className="text-[13px] text-slate-600">
          The problem tracker is public, so please describe the issue without pasting your CV or personal details into
          it. Your files never leave this device unless you export, share or sync them yourself.
        </p>
        <SupportForm defaultName={sync.name ?? sync.email?.split('@')[0] ?? ''} defaultEmail={sync.email ?? ''} />
      </CardBody>
    </Card>
  );
}
