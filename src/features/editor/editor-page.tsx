import { ArrowLeft, ArrowRight, Check, ChevronDown, CloudAlert, History, ListChecks, LoaderCircle, Redo2, ScanSearch, Share2, Target, Undo2, UserRound } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { ResumePreview } from '@/components/resume/preview';
import { Button } from '@/components/ui/button';
import { Card, EmptyState, Spinner } from '@/components/ui/card';
import { Tabs, TabPanel } from '@/components/ui/overlay';
import { useDocumentTitle, useMediaQuery } from '@/hooks/use-media-query';
import { sectionText } from '@/lib/model/query';
import { encodeResumeLink } from '@/lib/share/link';
import type { Resume, Section } from '@/lib/model/schema';
import type { SourceRef } from '@/lib/templates/document';
import { cn, errorMessage } from '@/lib/utils';
import { AssistantDialog } from '../ai/assistant-dialog';
import { CoachDialog } from '../coach/coach-dialog';
import { ExportMenu, resumeExport } from '../export/export-menu';
import { EditorContext, type AssistantRequest } from './actions';
import { DesignPanel } from './design-panel';
import { ProfileForm } from './profile-form';
import { sectionDomId, SectionList } from './section-list';
import { TargetForm } from './target-form';
import { useResumeEditor, type SaveState } from './use-resume-editor';
import { VersionsDialog } from './versions-dialog';

type Tab = 'content' | 'design' | 'preview';

function SaveStatus({ state }: { state: SaveState }) {
  return (
    <span className="flex items-center gap-1 text-xs text-slate-500" role="status">
      {state === 'saving' ? (
        <LoaderCircle className="size-3 animate-spin" aria-hidden />
      ) : state === 'saved' ? (
        <Check className="size-3 text-emerald-600" aria-hidden />
      ) : (
        <CloudAlert className="size-3 text-rose-600" aria-hidden />
      )}
      <span className="hidden sm:inline">{state === 'saving' ? 'Saving…' : state === 'saved' ? 'Saved on this device' : 'Could not save'}</span>
    </span>
  );
}

function Panel({
  title,
  icon,
  summary,
  defaultOpen,
  open: openProp,
  onOpenChange,
  children,
}: {
  title: string;
  icon: ReactNode;
  summary?: string;
  defaultOpen: boolean;
  /** Controlled mode: lets the section navigator open this panel on jump. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  children: ReactNode;
}) {
  const [internalOpen, setInternalOpen] = useState(defaultOpen);
  const open = openProp ?? internalOpen;
  const setOpen = onOpenChange ?? setInternalOpen;
  return (
    <Card>
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="flex w-full items-center gap-2.5 px-4 py-3 text-left">
        <span className="text-brand-600 [&_svg]:size-4.5">{icon}</span>
        <span className="text-[15px] font-semibold text-slate-900">{title}</span>
        <span className="min-w-0 flex-1 truncate text-xs text-slate-500">{!open && summary}</span>
        <ChevronDown className={cn('size-4 text-slate-400 transition-transform', !open && '-rotate-90')} aria-hidden />
      </button>
      {open && <div className="border-t border-slate-100 p-3 sm:p-4">{children}</div>}
    </Card>
  );
}

type NavStatus = 'done' | 'empty' | 'hidden';

interface NavEntry {
  id: string;
  label: string;
  domId: string;
  status: NavStatus;
}

function sectionNavStatus(section: Section): NavStatus {
  if (!section.visible) return 'hidden';
  return sectionText(section).trim() ? 'done' : 'empty';
}

const STATUS_DOT: Record<NavStatus, string> = {
  done: 'bg-emerald-500',
  empty: 'bg-amber-500',
  hidden: 'bg-slate-300',
};

const STATUS_LABEL: Record<NavStatus, string> = {
  done: 'filled in',
  empty: 'still empty',
  hidden: 'hidden from resume',
};

/**
 * Sticky contents bar for the editor: progress at a glance, one-tap jumps to
 * any section, and a "next unfinished" shortcut so nobody has to scroll the
 * whole form hunting for what is missing.
 */
function SectionNavigator({
  entries,
  activeId,
  onJump,
  onExpandAll,
  onCollapseAll,
}: {
  entries: NavEntry[];
  activeId: string | null;
  onJump: (id: string) => void;
  onExpandAll: () => void;
  onCollapseAll: () => void;
}) {
  const done = entries.filter((e) => e.status === 'done').length;
  const next = entries.find((e) => e.status === 'empty');
  const pct = entries.length ? Math.round((done / entries.length) * 100) : 0;

  return (
    <div className="sticky top-3 z-20 rounded-xl border border-slate-200 bg-white p-3 shadow-card sm:bg-white/95 sm:backdrop-blur">
      <div className="flex flex-wrap items-center gap-2">
        <ListChecks className="size-4 shrink-0 text-brand-600" aria-hidden />
        <span className="text-sm font-semibold text-slate-900">Sections</span>
        <span className="text-xs text-slate-500">
          {done} of {entries.length} filled
        </span>
        <span className="ml-auto flex gap-1 text-xs">
          <button type="button" className="rounded px-1.5 py-0.5 font-medium text-brand-700 hover:bg-brand-50" onClick={onExpandAll}>
            Expand all
          </button>
          <button type="button" className="rounded px-1.5 py-0.5 font-medium text-brand-700 hover:bg-brand-50" onClick={onCollapseAll}>
            Collapse all
          </button>
        </span>
      </div>
      <div
        className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        aria-label={`Resume sections filled: ${pct}%`}
      >
        <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${pct}%` }} />
      </div>
      <div className="mt-2.5 flex gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {entries.map((entry) => {
          const active = entry.id === activeId;
          return (
            <button
              key={entry.id}
              type="button"
              data-nav-id={entry.id}
              onClick={() => onJump(entry.id)}
              aria-label={`Go to ${entry.label} — ${STATUS_LABEL[entry.status]}`}
              className={cn(
                'flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-[13px] font-medium whitespace-nowrap transition-colors',
                active
                  ? 'border-brand-600 bg-brand-600 text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:border-brand-300 hover:text-brand-700',
              )}
            >
              <span className={cn('size-2 rounded-full', active ? 'bg-white/90' : STATUS_DOT[entry.status])} aria-hidden />
              {entry.label}
            </button>
          );
        })}
      </div>
      {next && (
        <button
          type="button"
          onClick={() => onJump(next.id)}
          className="mt-2.5 flex w-full items-center gap-1.5 rounded-lg bg-amber-50 px-3 py-2 text-left text-[13px] font-medium text-amber-800 transition-colors hover:bg-amber-100"
        >
          Next unfinished: {next.label}
          <ArrowRight className="ml-auto size-4 shrink-0" aria-hidden />
        </button>
      )}
    </div>
  );
}

export function EditorPage() {
  const { id = '' } = useParams();
  const editor = useResumeEditor(id);
  useDocumentTitle(editor.resume?.name ?? 'Editor');

  if (editor.status === 'loading') return <Spinner className="h-dvh" />;
  if (!editor.resume) {
    return (
      <div className="mx-auto max-w-lg px-4 py-20">
        <EmptyState
          icon={CloudAlert}
          title={editor.status === 'missing' ? 'Resume not found' : 'Could not open this resume'}
          action={
            <Button asChild variant="primary">
              <Link to="/dashboard">Back to your resumes</Link>
            </Button>
          }
        >
          {editor.error ?? 'It may have been deleted, or created in another browser.'}
        </EmptyState>
      </div>
    );
  }
  return <Editor key={id} resume={editor.resume} editor={editor} />;
}

/** Scrolls the editor to a section once it has been painted. */
function scrollToSection(sectionId: string) {
  requestAnimationFrame(() => {
    const domId = sectionId === 'profile' ? 'profile-panel' : sectionId === 'target' ? 'target-panel' : sectionDomId(sectionId);
    document.getElementById(domId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
}

function Editor({ resume, editor }: { resume: Resume; editor: ReturnType<typeof useResumeEditor> }) {
  const { update, undo, redo, flush } = editor;
  const desktop = useMediaQuery('(min-width: 1024px)');
  const [params, setParams] = useSearchParams();
  const [tab, setTab] = useState<Tab>(params.get('tab') === 'design' ? 'design' : 'content');
  // Start as a tidy contents list instead of one endless scroll: only the
  // first unfinished section (or the first section, when all are filled) is
  // open. A ?focus= deep link opens just that section.
  const [collapsed, setCollapsed] = useState<Set<string>>(() => {
    const ids = resume.sections.map((s) => s.id);
    const focus = params.get('focus');
    const openId = ids.includes(focus ?? '')
      ? focus
      : (resume.sections.find((s) => sectionNavStatus(s) === 'empty')?.id ?? resume.sections[0]?.id);
    return new Set(ids.filter((id) => id !== openId));
  });
  const [profileOpen, setProfileOpen] = useState(!resume.profile.fullName || params.get('focus') === 'profile');
  const [targetOpen, setTargetOpen] = useState(false);
  const [activeNavId, setActiveNavId] = useState<string | null>(null);
  const [assistant, setAssistant] = useState<AssistantRequest | null>(null);
  const [versionsOpen, setVersionsOpen] = useState(false);
  const context = useMemo(() => ({ update, assist: setAssistant }), [update]);


  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.altKey || assistant || versionsOpen) return;
      const key = event.key.toLowerCase();
      if (key === 's') {
        event.preventDefault();
        void flush().then(() => toast.success('Saved on this device'));
      } else if (key === 'z' || key === 'y') {
        event.preventDefault();
        if (key === 'y' || event.shiftKey) redo();
        else undo();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [undo, redo, flush, assistant, versionsOpen]);

  const toggle = useCallback(
    (sectionId: string) =>
      setCollapsed((current) => {
        const next = new Set(current);
        if (!next.delete(sectionId)) next.add(sectionId);
        return next;
      }),
    [],
  );

  const navEntries = useMemo<NavEntry[]>(
    () => [
      {
        id: 'profile',
        label: 'Personal details',
        domId: 'profile-panel',
        status: resume.profile.fullName.trim() && (resume.profile.email.trim() || resume.profile.phone.trim()) ? 'done' : 'empty',
      },
      { id: 'target', label: 'Target job', domId: 'target-panel', status: resume.target.role.trim() ? 'done' : 'empty' },
      ...resume.sections.map((s) => ({ id: s.id, label: s.title.trim() || 'Section', domId: sectionDomId(s.id), status: sectionNavStatus(s) })),
    ],
    [resume],
  );

  /** Opens a section (in whichever panel it lives) and scrolls it into view. */
  const jumpTo = useCallback((sectionId: string) => {
    setTab('content');
    if (sectionId === 'profile') setProfileOpen(true);
    else if (sectionId === 'target') setTargetOpen(true);
    else setCollapsed((current) => new Set([...current].filter((s) => s !== sectionId)));
    // Wait two frames so the panel switch + accordion opening have painted.
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        const domId = sectionId === 'profile' ? 'profile-panel' : sectionId === 'target' ? 'target-panel' : sectionDomId(sectionId);
        document.getElementById(domId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }),
    );
  }, []);

  const expandAll = useCallback(() => {
    setCollapsed(new Set());
    setProfileOpen(true);
    setTargetOpen(true);
  }, []);

  const collapseAll = useCallback(() => {
    setCollapsed(new Set(resume.sections.map((s) => s.id)));
    setProfileOpen(false);
    setTargetOpen(false);
  }, [resume.sections]);

  // Clicking text in the preview jumps to the matching section.
  const pick = useCallback((ref: SourceRef) => jumpTo(ref.sectionId), [jumpTo]);

  // Highlight the chip for the section currently in view (scroll-spy).
  const navKey = navEntries.map((e) => e.domId).join(',');
  useEffect(() => {
    const domIds = navKey.split(',').filter(Boolean);
    const observer = new IntersectionObserver(
      (observerEntries) => {
        for (const observerEntry of observerEntries) {
          if (observerEntry.isIntersecting) {
            const entry = navEntries.find((e) => e.domId === observerEntry.target.id);
            if (entry) setActiveNavId(entry.id);
          }
        }
      },
      { rootMargin: '-140px 0px -55% 0px', threshold: 0 },
    );
    for (const domId of domIds) {
      const el = document.getElementById(domId);
      if (el) observer.observe(el);
    }
    return () => observer.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navKey]);

  // Keep the active chip visible inside the horizontally scrolling chip row.
  useEffect(() => {
    if (!activeNavId) return;
    document.querySelector(`[data-nav-id="${CSS.escape(activeNavId)}"]`)?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }, [activeNavId]);

  // Deep links from the resume check: ?focus=<section id> or ?tab=design. On arrival
  // every section is open and the content tab is shown, so scrolling is enough.
  useEffect(() => {
    const focus = params.get('focus');
    if (focus) scrollToSection(focus);
    if (params.size) setParams({}, { replace: true });
  }, [params, setParams]);

  const activeTab: Tab = desktop && tab === 'preview' ? 'content' : tab;
  const profileSummary = [resume.profile.fullName, resume.profile.headline].filter(Boolean).join(' · ');

  return (
    <EditorContext.Provider value={context}>
      <div className="flex min-h-dvh flex-col lg:h-dvh">
        <header className="sticky top-0 z-30 flex items-center gap-1.5 border-b sm:gap-2 border-slate-200 bg-white pt-[max(0.5rem,env(safe-area-inset-top))] pr-[max(0.5rem,env(safe-area-inset-right))] pb-2 pl-[max(0.5rem,env(safe-area-inset-left))] sm:bg-white/95 sm:backdrop-blur sm:pr-[max(1rem,env(safe-area-inset-right))] sm:pl-[max(1rem,env(safe-area-inset-left))]">
          <Button asChild variant="ghost" size="icon" aria-label="Back to your resumes">
            <Link to="/dashboard">
              <ArrowLeft />
            </Link>
          </Button>
          <div className="min-w-0 flex-1">
            <input
              aria-label="Resume name"
              value={resume.name}
              onChange={(e) => update((d) => void (d.name = e.target.value))}
              className="w-full min-w-0 max-w-sm truncate rounded-md bg-transparent px-1.5 py-0.5 text-base font-semibold text-slate-900 outline-none hover:bg-slate-100 focus:bg-slate-100 sm:text-sm"
            />
            <div className="px-1.5">
              <SaveStatus state={editor.saveState} />
            </div>
          </div>
          <Button variant="ghost" size="icon-sm" aria-label="Undo" title="Undo (Ctrl+Z)" disabled={!editor.canUndo} onClick={undo}>
            <Undo2 />
          </Button>
          <Button variant="ghost" size="icon-sm" className="hidden sm:inline-flex" aria-label="Redo" title="Redo (Ctrl+Shift+Z)" disabled={!editor.canRedo} onClick={redo}>
            <Redo2 />
          </Button>
          <Button variant="ghost" size="icon-sm" aria-label="Version history" title="Version history" onClick={() => setVersionsOpen(true)}>
            <History />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Copy share link"
            title="Copy a link anyone can open to view this resume"
            onClick={() => {
              void (async () => {
                try {
                  const link = await encodeResumeLink(resume, window.location.origin);
                  if (link.length > 100_000) {
                    toast.warning('This resume is very large, so its link is very long and may be cut off when pasted.');
                  }
                  try {
                    await navigator.clipboard.writeText(link);
                    toast.success('Share link copied — anyone with it can view this resume.');
                  } catch {
                    window.prompt('Copy your share link:', link);
                  }
                } catch (error) {
                  toast.error(errorMessage(error));
                }
              })();
            }}
          >
            <Share2 />
          </Button>
          <Button asChild size="sm" className="hidden sm:inline-flex">
            <Link to={`/resumes/${resume.id}/check`} onClick={() => void flush()}>
              <ScanSearch /> Check resume
            </Link>
          </Button>
          <ExportMenu source={resumeExport(resume)} />
        </header>

        <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
          <div className="min-w-0 lg:w-[34rem] lg:shrink-0 lg:overflow-y-auto lg:border-r lg:border-slate-200 xl:w-[38rem]">
            <Tabs
              value={activeTab}
              onValueChange={setTab}
              className="p-3 sm:p-4"
              tabs={[
                { value: 'content', label: 'Content' },
                { value: 'design', label: 'Design' },
                ...(desktop ? [] : [{ value: 'preview' as const, label: 'Preview' }]),
              ]}
            >
              <TabPanel value="content" className="space-y-3">
                <SectionNavigator entries={navEntries} activeId={activeNavId} onJump={jumpTo} onExpandAll={expandAll} onCollapseAll={collapseAll} />
                <div id="profile-panel" className="scroll-mt-44">
                  <Panel title="Personal details" icon={<UserRound />} summary={profileSummary} defaultOpen={false} open={profileOpen} onOpenChange={setProfileOpen}>
                    <ProfileForm profile={resume.profile} onChange={(patch) => update((d) => void Object.assign(d.profile, patch))} />
                  </Panel>
                </div>
                <div id="target-panel" className="scroll-mt-44">
                  <Panel title="Target job" icon={<Target />} summary={resume.target.role} defaultOpen={false} open={targetOpen} onOpenChange={setTargetOpen}>
                    <TargetForm target={resume.target} onChange={(patch) => update((d) => void Object.assign(d.target, patch))} />
                  </Panel>
                </div>
                <SectionList resume={resume} collapsed={collapsed} onToggle={toggle} />
                <div className="flex justify-center pt-2 pb-6 sm:hidden">
                  <Button asChild variant="secondary">
                    <Link to={`/resumes/${resume.id}/check`} onClick={() => void flush()}>
                      <ScanSearch /> Check resume
                    </Link>
                  </Button>
                </div>
              </TabPanel>
              <TabPanel value="design">
                <DesignPanel design={resume.design} onChange={(patch) => update((d) => void Object.assign(d.design, patch))} />
              </TabPanel>
              {!desktop && (
                <TabPanel value="preview">
                  <ResumePreview resume={resume} onPick={pick} />
                </TabPanel>
              )}
            </Tabs>
          </div>
          {desktop && (
            <div className="min-w-0 flex-1 overflow-y-auto bg-slate-100 p-4 xl:p-6">
              <div className="mx-auto max-w-[50rem]">
                <ResumePreview resume={resume} onPick={pick} />
              </div>
            </div>
          )}
        </div>
      </div>
      <AssistantDialog request={assistant?.kind === 'coach' ? null : assistant} resume={resume} update={update} onClose={() => setAssistant(null)} />
      <CoachDialog target={assistant?.kind === 'coach' ? assistant : null} resume={resume} update={update} onClose={() => setAssistant(null)} />
      <VersionsDialog open={versionsOpen} onOpenChange={setVersionsOpen} resume={resume} flush={flush} />
    </EditorContext.Provider>
  );
}
