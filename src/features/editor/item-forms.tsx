import { ArrowDown, ArrowUp, ChevronDown, Plus, Trash2 } from 'lucide-react';
import { memo, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { useConfirm } from '@/components/ui/confirm';
import { Field, Input, Textarea, TextField } from '@/components/ui/form';
import { TagInput } from '@/components/ui/tag-input';
import { fromStored } from '@/lib/model/dates';
import type {
  AwardItem,
  CertificationItem,
  CustomItem,
  EducationItem,
  ExperienceItem,
  ItemSectionType,
  LanguageItem,
  ProjectItem,
  PublicationItem,
  SectionOf,
  SkillGroup,
} from '@/lib/model/schema';
import { cn } from '@/lib/utils';
import { addItem, moveItem, patchItem, removeItem, useEditor } from './actions';
import { BulletList } from './bullet-list';
import { MonthYear } from './date-field';

const addLabels: Record<ItemSectionType, string> = {
  experience: 'Add role',
  volunteer: 'Add volunteer role',
  education: 'Add education',
  skills: 'Add skill group',
  projects: 'Add project',
  certifications: 'Add certification',
  languages: 'Add language',
  awards: 'Add award',
  publications: 'Add publication',
  custom: 'Add entry',
};

function ItemCard({
  title,
  index,
  count,
  onMove,
  onDelete,
  children,
}: {
  title: string;
  index: number;
  count: number;
  onMove: (delta: number) => void;
  onDelete: () => void;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(true);
  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50/60">
      <div className="flex items-center gap-1 py-1 pr-1 pl-3">
        <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="flex min-w-0 flex-1 items-center gap-2 py-1.5 text-left">
          <ChevronDown className={cn('size-4 shrink-0 text-slate-400 transition-transform', !open && '-rotate-90')} />
          <span className="truncate text-sm font-medium text-slate-800">{title}</span>
        </button>
        <Button variant="ghost" size="icon-sm" aria-label="Move entry up" disabled={index === 0} onClick={() => onMove(-1)}>
          <ArrowUp />
        </Button>
        <Button variant="ghost" size="icon-sm" aria-label="Move entry down" disabled={index === count - 1} onClick={() => onMove(1)}>
          <ArrowDown />
        </Button>
        <Button variant="ghost" size="icon-sm" aria-label={`Delete ${title}`} onClick={onDelete}>
          <Trash2 />
        </Button>
      </div>
      {open && <div className="space-y-3 border-t border-slate-200 bg-white p-3 sm:p-4">{children}</div>}
    </div>
  );
}

const grid = 'grid grid-cols-1 gap-3 sm:grid-cols-2 [&>*]:min-w-0';

function DateRange({
  item,
  onPatch,
  currentLabel,
}: {
  item: { start: string; end: string; current: boolean };
  onPatch: (patch: { start?: string; end?: string; current?: boolean }) => void;
  currentLabel: string;
}) {
  const a = fromStored(item.start);
  const b = fromStored(item.end);
  const backwards = a && b && !item.current && (b.year < a.year || (b.year === a.year && (b.month ?? 12) < (a.month ?? 1)));
  return (
    <div className="space-y-2">
      <div className={grid}>
        <MonthYear label="Start" value={item.start} onChange={(start) => onPatch({ start })} />
        <MonthYear label="End" value={item.current ? '' : item.end} disabled={item.current} onChange={(end) => onPatch({ end })} />
      </div>
      <label className="flex items-center gap-2 text-[13px] text-slate-600">
        <input type="checkbox" checked={item.current} onChange={(e) => onPatch({ current: e.target.checked })} className="size-4 rounded accent-brand-600" />
        {currentLabel}
      </label>
      {backwards && <p className="text-xs text-rose-600">The end date is before the start date.</p>}
    </div>
  );
}

function ExperienceForm({ sectionId, item }: { sectionId: string; item: ExperienceItem }) {
  const { update, assist } = useEditor();
  const patch = (p: Partial<ExperienceItem>) => patchItem<'experience'>(update, sectionId, item.id, p);
  return (
    <>
      <div className={grid}>
        <TextField label="Job title" value={item.title} onValue={(title) => patch({ title })} placeholder="e.g. Customer Service Officer" />
        <TextField label="Employer" value={item.organization} onValue={(organization) => patch({ organization })} placeholder="e.g. Acme Ltd" />
        <TextField label="Location" value={item.location} onValue={(location) => patch({ location })} placeholder="City, Country or Remote" className="sm:col-span-2" />
      </div>
      <DateRange item={item} onPatch={patch} currentLabel="I currently work here" />
      <BulletList
        bullets={item.bullets}
        onChange={(bullets) => patch({ bullets })}
        onImprove={assist && ((bulletId) => assist({ kind: 'bullets', sectionId, itemId: item.id, bulletId }))}
        onCoach={assist && (() => assist({ kind: 'coach', sectionId, itemId: item.id }))}
      />
    </>
  );
}

function EducationForm({ sectionId, item }: { sectionId: string; item: EducationItem }) {
  const { update } = useEditor();
  const patch = (p: Partial<EducationItem>) => patchItem<'education'>(update, sectionId, item.id, p);
  return (
    <>
      <div className={grid}>
        <TextField label="School" value={item.school} onValue={(school) => patch({ school })} placeholder="e.g. University of Lagos" className="sm:col-span-2" />
        <TextField label="Degree or certificate" value={item.degree} onValue={(degree) => patch({ degree })} placeholder="e.g. B.Sc., HND, SSCE" />
        <TextField label="Field of study" value={item.field} onValue={(field) => patch({ field })} placeholder="e.g. Accounting" />
        <TextField label="Location" value={item.location} onValue={(location) => patch({ location })} />
        <TextField label="Grade (optional)" value={item.grade} onValue={(grade) => patch({ grade })} placeholder="e.g. Second Class Upper" />
      </div>
      <DateRange item={item} onPatch={patch} currentLabel="I am still studying here" />
      <BulletList
        label="Highlights (optional)"
        placeholder="e.g. Final-year project, relevant coursework, leadership roles"
        bullets={item.bullets}
        onChange={(bullets) => patch({ bullets })}
      />
    </>
  );
}

function SkillsForm({ sectionId, item }: { sectionId: string; item: SkillGroup }) {
  const { update } = useEditor();
  const patch = (p: Partial<SkillGroup>) => patchItem<'skills'>(update, sectionId, item.id, p);
  return (
    <>
      <TextField label="Group name (optional)" value={item.name} onValue={(name) => patch({ name })} placeholder="e.g. Technical, Tools, Languages" />
      <TagInput label="Skills" values={item.skills} onChange={(skills) => patch({ skills })} placeholder="Type a skill and press Enter" />
    </>
  );
}

function ProjectForm({ sectionId, item }: { sectionId: string; item: ProjectItem }) {
  const { update, assist } = useEditor();
  const patch = (p: Partial<ProjectItem>) => patchItem<'projects'>(update, sectionId, item.id, p);
  return (
    <>
      <div className={grid}>
        <TextField label="Project name" value={item.name} onValue={(name) => patch({ name })} />
        <TextField label="Your role (optional)" value={item.role} onValue={(role) => patch({ role })} placeholder="e.g. Creator, Team lead" />
        <TextField label="Link (optional)" value={item.link} onValue={(link) => patch({ link })} placeholder="github.com/you/project" className="sm:col-span-2" />
      </div>
      <TagInput label="Technologies or tools" values={item.technologies} onChange={(technologies) => patch({ technologies })} placeholder="Type and press Enter" />
      <DateRange item={item} onPatch={patch} currentLabel="Still working on it" />
      <BulletList
        label="What you did and the result"
        bullets={item.bullets}
        onChange={(bullets) => patch({ bullets })}
        onImprove={assist && ((bulletId) => assist({ kind: 'bullets', sectionId, itemId: item.id, bulletId }))}
      />
    </>
  );
}

function CertificationForm({ sectionId, item }: { sectionId: string; item: CertificationItem }) {
  const { update } = useEditor();
  const patch = (p: Partial<CertificationItem>) => patchItem<'certifications'>(update, sectionId, item.id, p);
  return (
    <div className={grid}>
      <TextField label="Certification" value={item.name} onValue={(name) => patch({ name })} className="sm:col-span-2" />
      <TextField label="Issuer" value={item.issuer} onValue={(issuer) => patch({ issuer })} />
      <TextField label="Credential ID (optional)" value={item.credentialId} onValue={(credentialId) => patch({ credentialId })} />
      <MonthYear label="Issued" value={item.date} onChange={(date) => patch({ date })} />
      <MonthYear label="Expires (optional)" value={item.expires} onChange={(expires) => patch({ expires })} />
      <TextField label="Verification link (optional)" value={item.link} onValue={(link) => patch({ link })} className="sm:col-span-2" />
    </div>
  );
}

function LanguageForm({ sectionId, item }: { sectionId: string; item: LanguageItem }) {
  const { update } = useEditor();
  const patch = (p: Partial<LanguageItem>) => patchItem<'languages'>(update, sectionId, item.id, p);
  return (
    <div className={grid}>
      <TextField label="Language" value={item.name} onValue={(name) => patch({ name })} />
      <Field label="Proficiency">
        {(a11y) => (
          <>
            <Input {...a11y} list={`levels-${item.id}`} value={item.level} onChange={(e) => patch({ level: e.target.value })} placeholder="e.g. Fluent" />
            <datalist id={`levels-${item.id}`}>
              {['Native', 'Fluent', 'Professional working', 'Conversational', 'Basic'].map((l) => (
                <option key={l} value={l} />
              ))}
            </datalist>
          </>
        )}
      </Field>
    </div>
  );
}

function AwardForm({ sectionId, item }: { sectionId: string; item: AwardItem }) {
  const { update } = useEditor();
  const patch = (p: Partial<AwardItem>) => patchItem<'awards'>(update, sectionId, item.id, p);
  return (
    <>
      <div className={grid}>
        <TextField label="Award or achievement" value={item.title} onValue={(title) => patch({ title })} className="sm:col-span-2" />
        <TextField label="Given by" value={item.issuer} onValue={(issuer) => patch({ issuer })} />
        <MonthYear label="Date" value={item.date} onChange={(date) => patch({ date })} />
      </div>
      <Field label="Details (optional)">{(a11y) => <Textarea {...a11y} rows={2} value={item.description} onChange={(e) => patch({ description: e.target.value })} />}</Field>
    </>
  );
}

function PublicationForm({ sectionId, item }: { sectionId: string; item: PublicationItem }) {
  const { update } = useEditor();
  const patch = (p: Partial<PublicationItem>) => patchItem<'publications'>(update, sectionId, item.id, p);
  return (
    <>
      <div className={grid}>
        <TextField label="Title" value={item.title} onValue={(title) => patch({ title })} className="sm:col-span-2" />
        <TextField label="Authors" value={item.authors} onValue={(authors) => patch({ authors })} placeholder="Surname, A., Surname, B." />
        <TextField label="Journal, conference or publisher" value={item.venue} onValue={(venue) => patch({ venue })} />
        <MonthYear label="Date" value={item.date} onChange={(date) => patch({ date })} />
        <TextField label="DOI or link" value={item.link} onValue={(link) => patch({ link })} />
      </div>
    </>
  );
}

function CustomForm({ sectionId, item }: { sectionId: string; item: CustomItem }) {
  const { update } = useEditor();
  const patch = (p: Partial<CustomItem>) => patchItem<'custom'>(update, sectionId, item.id, p);
  return (
    <>
      <div className={grid}>
        <TextField label="Heading (optional)" value={item.heading} onValue={(heading) => patch({ heading })} />
        <TextField label="Subheading (optional)" value={item.subheading} onValue={(subheading) => patch({ subheading })} />
        <MonthYear label="Date (optional)" value={item.date} onChange={(date) => patch({ date })} />
      </div>
      <BulletList label="Points" placeholder="" bullets={item.bullets} onChange={(bullets) => patch({ bullets })} />
    </>
  );
}

type Item = SectionOf<ItemSectionType>['items'][number];

function itemTitle(type: ItemSectionType, item: Item, index: number): string {
  const value = item as unknown as Record<string, string | string[]>;
  const primary = {
    experience: [value.title, value.organization],
    volunteer: [value.title, value.organization],
    education: [value.degree, value.school],
    skills: [value.name || (value.skills as string[] | undefined)?.slice(0, 3).join(', ')],
    projects: [value.name],
    certifications: [value.name],
    languages: [value.name],
    awards: [value.title],
    publications: [value.title],
    custom: [value.heading],
  }[type].filter(Boolean);
  return primary.join(' · ') || `Entry ${index + 1}`;
}

/**
 * Memoized per item: immer keeps untouched items referentially identical, so
 * editing one role/bullet no longer re-renders every other item's form.
 */
const MemoItemForm = memo(function MemoItemForm({ sectionId, type, item }: { sectionId: string; type: ItemSectionType; item: Item }) {
  const props = { sectionId };
  switch (type) {
    case 'experience':
    case 'volunteer':
      return <ExperienceForm {...props} item={item as ExperienceItem} />;
    case 'education':
      return <EducationForm {...props} item={item as EducationItem} />;
    case 'skills':
      return <SkillsForm {...props} item={item as SkillGroup} />;
    case 'projects':
      return <ProjectForm {...props} item={item as ProjectItem} />;
    case 'certifications':
      return <CertificationForm {...props} item={item as CertificationItem} />;
    case 'languages':
      return <LanguageForm {...props} item={item as LanguageItem} />;
    case 'awards':
      return <AwardForm {...props} item={item as AwardItem} />;
    case 'publications':
      return <PublicationForm {...props} item={item as PublicationItem} />;
    case 'custom':
      return <CustomForm {...props} item={item as CustomItem} />;
  }
});

export function ItemList({ section }: { section: SectionOf<ItemSectionType> }) {
  const { update } = useEditor();
  const confirm = useConfirm();
  const items = section.items as Item[];

  const remove = async (item: Item, index: number) => {
    const hasContent = Object.entries(item).some(([k, v]) => k !== 'id' && (Array.isArray(v) ? v.length && JSON.stringify(v).length > 45 : typeof v === 'string' && v.trim()));
    if (hasContent && !(await confirm({ title: `Delete “${itemTitle(section.type, item, index)}”?`, confirmLabel: 'Delete', danger: true }))) return;
    removeItem(update, section.id, item.id);
  };

  const form = (item: Item) => <MemoItemForm sectionId={section.id} type={section.type} item={item} />;

  return (
    <div className="space-y-3">
      {items.map((item, index) => (
        <ItemCard
          key={item.id}
          title={itemTitle(section.type, item, index)}
          index={index}
          count={items.length}
          onMove={(delta) => moveItem(update, section.id, item.id, delta)}
          onDelete={() => void remove(item, index)}
        >
          {form(item)}
        </ItemCard>
      ))}
      <Button size="sm" variant="secondary" onClick={() => addItem(update, section)}>
        <Plus /> {addLabels[section.type]}
      </Button>
    </div>
  );
}
