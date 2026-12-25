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
import { memo, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardBody, CardHeader, CollapseToggle, PageHeader } from '@/components/ui/card';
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
import { debounce, errorMessage, plural, SUPPORT_URL } from '@/lib/utils';
import { ProfileForm } from '../editor/profile-form';
import { AiSettingsCard } from './ai-settings';
import { SyncCard } from './sync-card';

/** Skips re-rendering the contact form while only unrelated settings are being edited. */
const MemoProfileForm = memo(ProfileForm);

const SECTIONS = [
  { id: 'ai', label: 'AI assistant', icon: Sparkles },
  { id: 'defaults', label: 'Defaults & contact', icon: SlidersHorizontal },
  { id: 'sync', label: 'Cloud sync', icon: Cloud },
  { id: 'data', label: 'Your data', icon: Database },
  { id: 'privacy', label: 'Privacy', icon: ShieldCheck },
  { id: 'help', label: 'Help & support', icon: LifeBuoy },
] as const;
type SectionId = (typeof SECTIONS)[number]['id'];

function Section({ id, children }: { id: SectionId; children: ReactNode }) {
  return (
    <div id={`settings-${id}`} className="scroll-mt-24">
      {children}
    </div>
  );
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
  // Sections start expanded; collapsing just folds the long page away.
  const [collapsed, setCollapsed] = useState<ReadonlySet<SectionId>>(() => new Set());
  const toggleSection = useCallback((id: SectionId) => {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);
  const jumpTo = (id: SectionId) => {
    if (collapsed.has(id)) toggleSection(id);
    document.getElementById(`settings-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  const visibleSections = SECTIONS.filter((s) => s.id !== 'sync' || sync.enabled);
  return (
    <>
      <PageHeader title="Settings" />
      <div className="mx-auto grid grid-cols-1 max-w-3xl gap-4 lg:mx-0">
        <nav aria-label="Settings sections" className="flex gap-2 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {visibleSections.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => jumpTo(id)}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-[13px] font-medium text-slate-700 shadow-xs transition-colors hover:border-brand-300 hover:text-brand-700"
            >
              <Icon className="size-4" aria-hidden /> {label}
            </button>
          ))}
        </nav>
        <Section id="ai">
          {ai.data ? (
            <AiSettingsCard initial={ai.data} collapsed={collapsed.has('ai')} onToggleCollapse={() => toggleSection('ai')} />
          ) : (
            <CardSkeleton />
          )}
        </Section>
        <Section id="defaults">
          {preferences.data ? (
            <PreferencesCard initial={preferences.data} collapsed={collapsed.has('defaults')} onToggleCollapse={() => toggleSection('defaults')} />
          ) : (
            <CardSkeleton />
          )}
        </Section>
        {sync.enabled && (
          <Section id="sync">
            <SyncCard collapsed={collapsed.has('sync')} onToggleCollapse={() => toggleSection('sync')} />
          </Section>
        )}
        <Section id="data">
          <DataCard
            onRestored={() => setGeneration((g) => g + 1)}
            collapsed={collapsed.has('data')}
            onToggleCollapse={() => toggleSection('data')}
          />
        </Section>
        <Section id="privacy">
          <PrivacyCard collapsed={collapsed.has('privacy')} onToggleCollapse={() => toggleSection('privacy')} />
        </Section>
        <Section id="help">
          <HelpCard collapsed={collapsed.has('help')} onToggleCollapse={() => toggleSection('help')} />
        </Section>
      </div>
    </>
  );
}

function PreferencesCard({
  initial,
  collapsed,
  onToggleCollapse,
}: {
  initial: Preferences;
  collapsed: boolean;
  onToggleCollapse: () => void;
}) {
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
        <CardHeader
          icon={SlidersHorizontal}
          title="Defaults"
          description="Used for new resumes."
          action={<CollapseToggle collapsed={collapsed} onToggle={onToggleCollapse} label="Defaults" />}
        />
        {!collapsed && (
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
        )}
      </Card>
      <Card>
        <CardHeader
          icon={UserRound}
          title="Your contact details"
          description="Optional. Filled into new resumes so you type them once."
          action={<CollapseToggle collapsed={collapsed} onToggle={onToggleCollapse} label="Your contact details" />}
        />
        {!collapsed && (
          <CardBody>
            <MemoProfileForm profile={value.profile} onChange={patchProfile} />
          </CardBody>
        )}
      </Card>
      <AnswersCard answers={value.applicationAnswers} onChange={onAnswersChange} collapsed={collapsed} onToggleCollapse={onToggleCollapse} />
    </div>
  );
}

const ANSWER_PRESETS = ['Notice period', 'Salary expectation', 'NYSC status', 'Resumption date', 'Referees'];

const newAnswerId = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `a-${Date.now()}`);

const AnswersCard = memo(function AnswersCard({
  answers,
  onChange,
  collapsed,
  onToggleCollapse,
}: {
  answers: Preferences['applicationAnswers'];
  onChange: (next: Preferences['applicationAnswers']) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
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
        action={<CollapseToggle collapsed={collapsed} onToggle={onToggleCollapse} label="Application answers" />}
      />
      {!collapsed && (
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
      )}
    </Card>
  );
});

function DataCard({
  onRestored,
  collapsed,
  onToggleCollapse,
}: {
  onRestored: () => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
}) {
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
        action={<CollapseToggle collapsed={collapsed} onToggle={onToggleCollapse} label="Your data" />}
      />
      {!collapsed && (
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
      )}
    </Card>
  );
}

function PrivacyCard({ collapsed, onToggleCollapse }: { collapsed: boolean; onToggleCollapse: () => void }) {
  const sync = useSync();
  return (
    <Card>
      <CardHeader icon={ShieldCheck} title="Privacy" action={<CollapseToggle collapsed={collapsed} onToggle={onToggleCollapse} label="Privacy" />} />
      {!collapsed && (
        <CardBody>
          <ul className="list-disc space-y-1.5 pl-5 text-[13px] text-slate-600">
            <li>{sync.enabled ? 'No tracking, analytics or advertising. An account is optional.' : 'No account, tracking, analytics or advertising.'}</li>
            <li>
              Resumes, job descriptions and letters are stored in your browser.
              {sync.enabled && ' If you sign in, a copy is also kept in this site’s database.'}
            </li>
            <li>Imported files are read on your device; they are never uploaded.</li>
            <li>If you turn on AI, only the text needed for a task is sent to the provider you chose — not your name or contact details.</li>
          </ul>
        </CardBody>
      )}
    </Card>
  );
}

function HelpCard({ collapsed, onToggleCollapse }: { collapsed: boolean; onToggleCollapse: () => void }) {
  return (
    <Card>
      <CardHeader
        icon={LifeBuoy}
        title="Help & support"
        description="Stuck with something? Start with the guide, or tell us what broke."
        action={<CollapseToggle collapsed={collapsed} onToggle={onToggleCollapse} label="Help & support" />}
      />
      {!collapsed && (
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
        </CardBody>
      )}
    </Card>
  );
}
