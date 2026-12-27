import { ChevronDown, Mic, Plus, type LucideIcon } from 'lucide-react';
import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { EmptyState, PremiumBadge } from '@/components/ui/card';
import { Field, Select, TextField } from '@/components/ui/form';
import { Dialog } from '@/components/ui/overlay';
import { createResume, DEFAULT_SECTION_ORDER } from '@/lib/model/factory';
import { CAREER_LEVELS, type CareerLevel, type Resume, type SectionType, type TemplateId } from '@/lib/model/schema';
import { createSampleResume } from '@/lib/model/sample';
import { createAndSaveResume } from '@/lib/storage/repo';
import { loadPreferences } from '@/lib/storage/settings';
import { designForTemplate, TEMPLATES } from '@/lib/templates/registry';
import { templateImage } from '@/lib/templates/images';
import { usePremiumGate } from '@/hooks/use-premium-gate';
import { cn, errorMessage } from '@/lib/utils';
import { TemplatePicker } from '../editor/design-panel';
import { ConversationDraftDialog } from '../ai/conversation-draft';
import { LEVEL_LABELS } from '../editor/target-form';

export function sectionsFor(level: CareerLevel | '', templateId: TemplateId): SectionType[] {
  switch (level) {
    case 'student':
    case 'entry':
      return ['summary', 'education', 'experience', 'projects', 'skills', 'volunteer'];
    case 'career-change':
      return ['summary', 'skills', 'experience', 'projects', 'education', 'certifications'];
    case 'executive':
    case 'lead':
      return ['summary', 'experience', 'skills', 'education', 'certifications', 'awards'];
    default: {
      const order = TEMPLATES[templateId].sectionOrder.filter((t) => t !== 'awards' && t !== 'languages' && t !== 'volunteer');
      return order.length ? order : DEFAULT_SECTION_ORDER;
    }
  }
}

export async function createNewResume(options: { name: string; role: string; level: CareerLevel | ''; templateId: TemplateId }): Promise<Resume> {
  const preferences = await loadPreferences();
  const resume = createResume({
    name: options.name.trim() || (options.role.trim() ? `${options.role.trim()} resume` : 'My resume'),
    profile: { ...preferences.profile, headline: preferences.profile.headline || options.role.trim() },
    target: { role: options.role.trim(), level: options.level },
    sectionTypes: sectionsFor(options.level, options.templateId),
  });
  resume.design = designForTemplate(options.templateId, { ...resume.design, paperSize: preferences.paperSize, dateFormat: preferences.dateFormat });
  return createAndSaveResume(resume);
}

export async function createSample(templateId?: TemplateId): Promise<Resume> {
  const preferences = await loadPreferences();
  const resume = createSampleResume(templateId);
  resume.design = designForTemplate(templateId ?? 'modern', { ...resume.design, paperSize: preferences.paperSize, dateFormat: preferences.dateFormat });
  return createAndSaveResume(resume, 'Added the sample resume');
}

export function NewResumeDialog({ open, onOpenChange, template }: { open: boolean; onOpenChange: (open: boolean) => void; template?: TemplateId }) {
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="New resume"
      description={template ? `With the ${TEMPLATES[template].name} template — you can change everything later.` : 'You can change everything later.'}
      className="max-w-2xl"
    >
      <NewResumeForm key={template ?? 'fresh'} template={template} />
    </Dialog>
  );
}

/**
 * Empty state for pages that need a resume before they can help (cover
 * letters, job match, interview prep). Starts resume creation right here
 * instead of sending a new user back to the resumes list empty-handed.
 */
export function CreateResumeFirst({ icon, children }: { icon: LucideIcon; children?: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <EmptyState
        icon={icon}
        title="Create a resume first"
        action={
          <>
            <Button variant="primary" onClick={() => setOpen(true)}>
              <Plus /> Create a resume
            </Button>
            <Button asChild variant="outline">
              <Link to="/import">Import an existing CV</Link>
            </Button>
          </>
        }
      >
        {children}
      </EmptyState>
      <NewResumeDialog open={open} onOpenChange={setOpen} />
    </>
  );
}

function NewResumeForm({ template }: { template?: TemplateId }) {
  const navigate = useNavigate();
  // When the user already picked a template (gallery "Use this template"), the
  // full picker stays hidden behind "Change" — they shouldn't have to scroll
  // past every other template again just to name their resume and continue.
  const preselected = template !== undefined;
  const [form, setForm] = useState({ name: '', role: '', level: '' as CareerLevel | '', templateId: template ?? 'modern' });
  const [showPicker, setShowPicker] = useState(!preselected);
  const [busy, setBusy] = useState(false);
  const [draftOpen, setDraftOpen] = useState(false);
  const premiumGate = usePremiumGate({
    message: 'Drafting by conversation is a Premium perk, free with a free sign-in — it also backs up and syncs your work across devices.',
  });
  const chosen = TEMPLATES[form.templateId];

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try {
      const resume = await createNewResume(form);
      await navigate(`/resumes/${resume.id}`);
    } catch (error) {
      toast.error(errorMessage(error));
      setBusy(false);
    }
  };

  const conversationCard = (
    <div className="flex flex-wrap items-center gap-3 rounded-xl border border-brand-100 bg-brand-50/60 px-3.5 py-3">
      <div className="min-w-48 flex-1">
        <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-slate-900">
          Prefer to talk it through?
          <PremiumBadge />
        </p>
        <p className="text-[13px] text-slate-600">Answer a few questions by voice or typing — we’ll draft your first CV for you to review.</p>
      </div>
      <Button
        type="button"
        variant="secondary"
        onClick={() => {
          if (!premiumGate(true)) setDraftOpen(true);
        }}
      >
        <Mic className="h-4 w-4" /> Draft by conversation
      </Button>
    </div>
  );

  const nameField = (
    <TextField label="Name this resume (optional)" value={form.name} onValue={(name) => setForm({ ...form, name })} placeholder="e.g. Banking applications" autoFocus={preselected} className="sm:col-span-2" />
  );
  const roleField = (
    <TextField label="Target job title (optional)" value={form.role} onValue={(role) => setForm({ ...form, role })} placeholder="e.g. Accountant" autoFocus={!preselected} />
  );
  const levelField = (
    <Field label="Career level (optional)">
      {(a11y) => (
        <Select {...a11y} value={form.level} onChange={(e) => setForm({ ...form, level: e.target.value as CareerLevel | '' })}>
          <option value="">Not sure</option>
          {CAREER_LEVELS.map((level) => (
            <option key={level} value={level}>
              {LEVEL_LABELS[level]}
            </option>
          ))}
        </Select>
      )}
    </Field>
  );

  return (
    <>
      <form onSubmit={(e) => void submit(e)} className="space-y-4">
        {!preselected && conversationCard}
        {preselected && (
          <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3">
            <img
              src={templateImage(chosen.id)}
              alt=""
              className="h-20 w-auto shrink-0 rounded-md border border-slate-200 shadow-card"
              loading="lazy"
            />
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-center gap-1.5 text-sm font-semibold text-slate-900">
                {chosen.name} <PremiumBadge />
              </p>
              <p className="mt-0.5 text-xs text-slate-500">{chosen.category} · {chosen.tagline}</p>
            </div>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              aria-expanded={showPicker}
              onClick={() => setShowPicker((v) => !v)}
            >
              {showPicker ? 'Done' : 'Change'}
              <ChevronDown className={cn('size-4 transition-transform', showPicker && 'rotate-180')} aria-hidden />
            </Button>
          </div>
        )}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {preselected ? (
            <>
              {nameField}
              {roleField}
              {levelField}
            </>
          ) : (
            <>
              {roleField}
              {levelField}
              {nameField}
            </>
          )}
        </div>
        {preselected && conversationCard}
        {showPicker && (
          <div className="space-y-2">
            <p className="text-[13px] font-medium text-slate-700">Template: {chosen.name}</p>
            <TemplatePicker
              value={form.templateId}
              onSelect={(templateId) => {
                setForm({ ...form, templateId });
                // Picking from the expanded list returns straight to the short form.
                if (preselected) setShowPicker(false);
              }}
            />
          </div>
        )}
        <div className="sticky bottom-0 -mx-5 -mb-4 mt-2 border-t border-slate-100 bg-white px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <div className="flex justify-end">
            <Button type="submit" variant="primary" loading={busy} className="w-full sm:w-auto">
              Create resume
            </Button>
          </div>
        </div>
      </form>
      <ConversationDraftDialog
        open={draftOpen}
        onOpenChange={setDraftOpen}
        templateId={form.templateId}
        onCreated={(resume) => void navigate(`/resumes/${resume.id}`)}
      />
    </>
  );
}
