import { memo } from 'react';
import { closestCenter, DndContext, KeyboardSensor, PointerSensor, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { ArrowDown, ArrowUp, ChevronDown, Eye, EyeOff, GripVertical, MoreHorizontal, Plus, Sparkles, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/card';
import { useConfirm } from '@/components/ui/confirm';
import { Textarea } from '@/components/ui/form';
import { Dropdown, MenuItem, MenuLabel, MenuSeparator } from '@/components/ui/overlay';
import { createItem, createSection, SECTION_LABELS } from '@/lib/model/factory';
import type { Resume, Section, SectionType } from '@/lib/model/schema';
import { cn, plural } from '@/lib/utils';
import { findSection, move, useEditor } from './actions';
import { ItemList } from './item-forms';

export const sectionDomId = (id: string) => `section-${id}`;

function SummaryBody({ section }: { section: Extract<Section, { type: 'summary' }> }) {
  const { update, assist } = useEditor();
  const words = section.content.trim() ? section.content.trim().split(/\s+/).length : 0;
  return (
    <div className="space-y-2">
      <Textarea
        aria-label={section.title}
        rows={4}
        value={section.content}
        placeholder="2–4 sentences: who you are, your experience, your strongest skills and a result you are proud of."
        onChange={(e) =>
          update((draft) => {
            const target = findSection(draft, section.id);
            if (target?.type === 'summary') target.content = e.target.value;
          })
        }
      />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className={cn('text-xs', words > 90 ? 'text-amber-600' : 'text-slate-500')}>
          {plural(words, 'word')} · aim for 30–90
        </span>
        {assist && (
          <Button size="sm" variant="secondary" onClick={() => assist({ kind: 'summary', sectionId: section.id })}>
            <Sparkles /> {section.content.trim() ? 'Improve summary' : 'Write it for me'}
          </Button>
        )}
      </div>
    </div>
  );
}

function SectionCardInner({
  section,
  index,
  count,
  open,
  onToggle,
}: {
  section: Section;
  index: number;
  count: number;
  open: boolean;
  onToggle: (id: string) => void;
}) {
  const { update, assist } = useEditor();
  const confirm = useConfirm();
  const { setNodeRef, attributes, listeners, transform, transition, isDragging } = useSortable({ id: section.id });

  const reorder = (delta: number) => update((d) => move(d.sections, index, index + delta));
  const setVisible = () =>
    update((d) => {
      const target = findSection(d, section.id);
      if (target) target.visible = !target.visible;
    });
  const remove = async () => {
    const empty = section.type === 'summary' ? !section.content.trim() : section.items.length === 0;
    if (!empty && !(await confirm({ title: `Delete the “${section.title}” section?`, description: 'Its content will be removed from this resume. You can restore it from version history.', confirmLabel: 'Delete section', danger: true }))) return;
    update((d) => {
      d.sections = d.sections.filter((s) => s.id !== section.id);
    });
  };

  return (
    <section
      ref={setNodeRef}
      id={sectionDomId(section.id)}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn('scroll-mt-44 rounded-xl border border-slate-200 bg-white shadow-card', isDragging && 'relative z-10 shadow-pop')}
      aria-label={`${section.title} section`}
    >
      <div className="flex items-center gap-1 px-2 py-2 sm:px-3">
        <button
          type="button"
          className="cursor-grab touch-none rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 active:cursor-grabbing"
          aria-label={`Drag to reorder ${section.title}`}
          {...attributes}
          {...listeners}
        >
          <GripVertical className="size-4" />
        </button>
        <input
          aria-label="Section title"
          value={section.title}
          onChange={(e) =>
            update((d) => {
              const target = findSection(d, section.id);
              if (target) target.title = e.target.value;
            })
          }
          className="min-w-0 flex-1 rounded-md bg-transparent px-1.5 py-1 text-base font-semibold text-slate-900 outline-none hover:bg-slate-50 focus:bg-slate-50 focus:ring-2 focus:ring-brand-500/30 sm:text-[15px]"
        />
        {!section.visible && <Badge tone="amber">Hidden</Badge>}
        <Button variant="ghost" size="icon-sm" aria-label={section.visible ? `Hide ${section.title} from the resume` : `Show ${section.title} on the resume`} aria-pressed={!section.visible} onClick={setVisible}>
          {section.visible ? <Eye /> : <EyeOff />}
        </Button>
        <Dropdown
          trigger={
            <Button variant="ghost" size="icon-sm" aria-label={`${section.title} options`}>
              <MoreHorizontal />
            </Button>
          }
        >
          <MenuItem disabled={index === 0} onSelect={() => reorder(-1)}>
            <ArrowUp /> Move up
          </MenuItem>
          <MenuItem disabled={index === count - 1} onSelect={() => reorder(1)}>
            <ArrowDown /> Move down
          </MenuItem>
          {section.type === 'skills' && assist && (
            <MenuItem onSelect={() => assist({ kind: 'skills' })}>
              <Sparkles /> Organise and suggest skills
            </MenuItem>
          )}
          <MenuSeparator />
          <MenuItem danger onSelect={() => void remove()}>
            <Trash2 /> Delete section
          </MenuItem>
        </Dropdown>
        <Button variant="ghost" size="icon-sm" aria-label={open ? `Collapse ${section.title}` : `Expand ${section.title}`} aria-expanded={open} onClick={() => onToggle(section.id)}>
          <ChevronDown className={cn('transition-transform', !open && '-rotate-90')} />
        </Button>
      </div>
      {open && <div className="border-t border-slate-100 p-3 sm:p-4">{section.type === 'summary' ? <SummaryBody section={section} /> : <ItemList section={section} />}</div>}
    </section>
  );
}

// Memoized: immer keeps untouched sections referentially identical, so typing
// in one section no longer re-renders every other section's form tree.
const SectionCard = memo(SectionCardInner);

const ADDABLE: SectionType[] = ['summary', 'experience', 'education', 'skills', 'projects', 'certifications', 'languages', 'awards', 'volunteer', 'publications', 'custom'];

export function AddSectionMenu({ resume }: { resume: Resume }) {
  const { update } = useEditor();
  const present = new Set(resume.sections.map((s) => s.type));
  const add = (type: SectionType) => {
    const section = createSection(type, type === 'custom' ? 'Additional Information' : undefined);
    if (section.type !== 'summary') (section.items as unknown[]).push(createItem(section.type));
    update((d) => {
      if (type === 'summary') d.sections.unshift(section);
      else d.sections.push(section);
    });
    requestAnimationFrame(() => document.getElementById(sectionDomId(section.id))?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  };
  return (
    <Dropdown
      align="center"
      trigger={
        <Button className="w-full border-dashed" size="lg">
          <Plus /> Add section
        </Button>
      }
    >
      <MenuLabel>Sections</MenuLabel>
      {ADDABLE.map((type) => (
        <MenuItem key={type} disabled={type !== 'custom' && present.has(type)} onSelect={() => add(type)}>
          {type === 'custom' ? 'Custom section' : SECTION_LABELS[type]}
        </MenuItem>
      ))}
    </Dropdown>
  );
}

export function SectionList({
  resume,
  collapsed,
  onToggle,
}: {
  resume: Resume;
  collapsed: Set<string>;
  onToggle: (id: string) => void;
}) {
  const { update } = useEditor();
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    update((d) => {
      const from = d.sections.findIndex((s) => s.id === active.id);
      const to = d.sections.findIndex((s) => s.id === over.id);
      if (from >= 0 && to >= 0) move(d.sections, from, to);
    });
  };

  return (
    <div className="space-y-3">
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={resume.sections.map((s) => s.id)} strategy={verticalListSortingStrategy}>
          {resume.sections.map((section, index) => (
            <SectionCard
              key={section.id}
              section={section}
              index={index}
              count={resume.sections.length}
              open={!collapsed.has(section.id)}
              onToggle={onToggle}
            />
          ))}
        </SortableContext>
      </DndContext>
      <AddSectionMenu resume={resume} />
    </div>
  );
}
