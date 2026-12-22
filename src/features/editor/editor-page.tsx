import { ArrowLeft, Check, ChevronDown, CloudAlert, History, LoaderCircle, Redo2, ScanSearch, Target, Undo2, UserRound } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { ResumePreview } from '@/components/resume/preview';
import { Button } from '@/components/ui/button';
import { Card, EmptyState, Spinner } from '@/components/ui/card';
import { Tabs, TabPanel } from '@/components/ui/overlay';
import { useDocumentTitle, useMediaQuery } from '@/hooks/use-media-query';
import type { Resume } from '@/lib/model/schema';
import type { SourceRef } from '@/lib/templates/document';
import { cn } from '@/lib/utils';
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

function Panel({ title, icon, summary, defaultOpen, children }: { title: string; icon: ReactNode; summary?: string; defaultOpen: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(defaultOpen);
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
              <Link to="/">Back to your resumes</Link>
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
    const target = document.getElementById(sectionId === 'profile' ? 'profile-panel' : sectionDomId(sectionId));
    target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
}

function Editor({ resume, editor }: { resume: Resume; editor: ReturnType<typeof useResumeEditor> }) {
  const { update, undo, redo, flush } = editor;
  const desktop = useMediaQuery('(min-width: 1024px)');
  const [params, setParams] = useSearchParams();
  const [tab, setTab] = useState<Tab>(params.get('tab') === 'design' ? 'design' : 'content');
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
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

  // Clicking text in the preview jumps to the matching section.
  const pick = useCallback((ref: SourceRef) => {
    setTab('content');
    setCollapsed((current) => new Set([...current].filter((s) => s !== ref.sectionId)));
    scrollToSection(ref.sectionId);
  }, []);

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
        <header className="sticky top-0 z-30 flex items-center gap-2 border-b border-slate-200 bg-white/95 px-2 py-2 backdrop-blur sm:px-4">
          <Button asChild variant="ghost" size="icon" aria-label="Back to your resumes">
            <Link to="/">
              <ArrowLeft />
            </Link>
          </Button>
          <div className="min-w-0 flex-1">
            <input
              aria-label="Resume name"
              value={resume.name}
              onChange={(e) => update((d) => void (d.name = e.target.value))}
              className="w-full max-w-sm truncate rounded-md bg-transparent px-1.5 py-0.5 text-sm font-semibold text-slate-900 outline-none hover:bg-slate-100 focus:bg-slate-100"
            />
            <div className="px-1.5">
              <SaveStatus state={editor.saveState} />
            </div>
          </div>
          <Button variant="ghost" size="icon-sm" aria-label="Undo" title="Undo (Ctrl+Z)" disabled={!editor.canUndo} onClick={undo}>
            <Undo2 />
          </Button>
          <Button variant="ghost" size="icon-sm" aria-label="Redo" title="Redo (Ctrl+Shift+Z)" disabled={!editor.canRedo} onClick={redo}>
            <Redo2 />
          </Button>
          <Button variant="ghost" size="icon-sm" aria-label="Version history" title="Version history" onClick={() => setVersionsOpen(true)}>
            <History />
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
                <div id="profile-panel" className="scroll-mt-20">
                  <Panel title="Personal details" icon={<UserRound />} summary={profileSummary} defaultOpen={!resume.profile.fullName || params.get('focus') === 'profile'}>
                    <ProfileForm profile={resume.profile} onChange={(patch) => update((d) => void Object.assign(d.profile, patch))} />
                  </Panel>
                </div>
                <Panel title="Target job" icon={<Target />} summary={resume.target.role} defaultOpen={false}>
                  <TargetForm target={resume.target} onChange={(patch) => update((d) => void Object.assign(d.target, patch))} />
                </Panel>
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
            <div className="min-w-0 flex-1 overflow-y-auto bg-slate-100 p-6">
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
