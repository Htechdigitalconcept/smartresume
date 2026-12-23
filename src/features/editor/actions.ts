/** Mutations shared by the editor and the import review screen. */
import { createContext, useContext } from 'react';
import { createItem, createSection } from '@/lib/model/factory';
import { newId } from '@/lib/model/ids';
import type { ItemOf, ItemSectionType, Resume, Section, SectionOf } from '@/lib/model/schema';

export type Update = (recipe: (draft: Resume) => void) => void;

export type AssistantRequest =
  | { kind: 'summary'; sectionId: string }
  | { kind: 'bullets'; sectionId: string; itemId: string; bulletId?: string }
  | { kind: 'skills' }
  /** the achievement coach, for one job or volunteer role */
  | { kind: 'coach'; sectionId: string; itemId: string };

export interface EditorContextValue {
  update: Update;
  /** opens the writing assistant; absent where it is not offered */
  assist?: (request: AssistantRequest) => void;
}

export const EditorContext = createContext<EditorContextValue | null>(null);

export function useEditor() {
  const value = useContext(EditorContext);
  if (!value) throw new Error('EditorContext is missing');
  return value;
}

type ItemSection = Exclude<Section, { type: 'summary' }>;

export function findSection(draft: Resume, sectionId: string): Section | undefined {
  return draft.sections.find((s) => s.id === sectionId);
}

export function findItems(draft: Resume, sectionId: string): { id: string }[] | undefined {
  const section = findSection(draft, sectionId);
  return section && section.type !== 'summary' ? (section as ItemSection).items : undefined;
}

export function patchItem<T extends ItemSectionType>(update: Update, sectionId: string, itemId: string, patch: Partial<ItemOf<T>>) {
  update((draft) => {
    const item = findItems(draft, sectionId)?.find((i) => i.id === itemId);
    if (item) Object.assign(item, patch);
  });
}

export function addItem(update: Update, section: SectionOf<ItemSectionType>) {
  update((draft) => {
    (findItems(draft, section.id) as unknown[] | undefined)?.push(createItem(section.type));
  });
}

export function removeItem(update: Update, sectionId: string, itemId: string) {
  update((draft) => {
    const items = findItems(draft, sectionId);
    const index = items?.findIndex((i) => i.id === itemId) ?? -1;
    if (index >= 0) items!.splice(index, 1);
  });
}

export function move<T>(list: T[], from: number, to: number) {
  if (to < 0 || to >= list.length || from === to) return;
  const [value] = list.splice(from, 1);
  list.splice(to, 0, value!);
}

export function moveItem(update: Update, sectionId: string, itemId: string, delta: number) {
  update((draft) => {
    const items = findItems(draft, sectionId);
    if (!items) return;
    const index = items.findIndex((i) => i.id === itemId);
    move(items, index, index + delta);
  });
}

/** Adds skills to the last group of the skills section, creating either if there is none. */
export function addSkills(draft: Resume, skills: string[]) {
  if (!skills.length) return;
  let section = draft.sections.find((s): s is SectionOf<'skills'> => s.type === 'skills');
  if (!section) draft.sections.push((section = createSection('skills') as SectionOf<'skills'>));
  section.visible = true;
  const last = section.items.at(-1);
  if (last) last.skills.push(...skills);
  else section.items.push({ id: newId(), name: '', skills: [...skills] });
}
