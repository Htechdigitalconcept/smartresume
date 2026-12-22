/** Loads one resume, applies edits with undo/redo and autosaves them locally. */
import { produce } from 'immer';
import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import type { Resume } from '@/lib/model/schema';
import { onChange } from '@/lib/storage/events';
import { getResume, saveResume } from '@/lib/storage/repo';
import { errorMessage } from '@/lib/utils';
import type { Update } from './actions';

const HISTORY_LIMIT = 100;
const COALESCE_MS = 800;

interface State {
  resume: Resume | null;
  past: Resume[];
  future: Resume[];
  lastEdit: number;
}

type Action =
  | { type: 'load'; resume: Resume | null }
  | { type: 'replace'; resume: Resume; at: number }
  | { type: 'update'; recipe: (draft: Resume) => void; at: number }
  | { type: 'undo' }
  | { type: 'redo' };

const push = (list: Resume[], item: Resume) => [...list.slice(-(HISTORY_LIMIT - 1)), item];

function reducer(state: State, action: Action): State {
  const { resume } = state;
  switch (action.type) {
    case 'load':
      return { resume: action.resume, past: [], future: [], lastEdit: 0 };
    case 'replace':
      return { resume: action.resume, past: resume ? push(state.past, resume) : state.past, future: [], lastEdit: 0 };
    case 'update': {
      if (!resume) return state;
      const next = produce(resume, action.recipe);
      if (next === resume) return state;
      const coalesce = action.at - state.lastEdit < COALESCE_MS && state.past.length > 0;
      return { resume: next, past: coalesce ? state.past : push(state.past, resume), future: [], lastEdit: action.at };
    }
    case 'undo': {
      const previous = state.past.at(-1);
      if (!previous || !resume) return state;
      return { resume: previous, past: state.past.slice(0, -1), future: [resume, ...state.future], lastEdit: 0 };
    }
    case 'redo': {
      const [next, ...future] = state.future;
      if (!next || !resume) return state;
      return { resume: next, past: push(state.past, resume), future, lastEdit: 0 };
    }
  }
}

export type SaveState = 'saved' | 'saving' | 'error';

export function useResumeEditor(id: string) {
  const [state, dispatch] = useReducer(reducer, { resume: null, past: [], future: [], lastEdit: 0 });
  const [loadState, setLoadState] = useState<{ id: string; status: 'loading' | 'ready' | 'missing' | 'error'; error?: string }>({
    id,
    status: 'loading',
  });
  const [saveState, setSaveState] = useState<SaveState>('saved');
  const current = useRef<Resume | null>(null);
  const saved = useRef<Resume | null>(null);
  const savedAt = useRef('');
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const flush = useCallback(async () => {
    clearTimeout(timer.current);
    const resume = current.current;
    if (!resume || resume === saved.current) return;
    saved.current = resume;
    try {
      const stored = await saveResume(resume);
      savedAt.current = stored.updatedAt;
      if (current.current === resume) setSaveState('saved');
    } catch (error) {
      saved.current = null;
      setSaveState('error');
      console.error(errorMessage(error));
    }
  }, []);

  useEffect(() => {
    let active = true;
    getResume(id).then(
      (resume) => {
        if (!active) return;
        current.current = saved.current = resume ?? null;
        savedAt.current = resume?.updatedAt ?? '';
        dispatch({ type: 'load', resume: resume ?? null });
        setLoadState({ id, status: resume ? 'ready' : 'missing' });
        setSaveState('saved');
      },
      (error: unknown) => active && setLoadState({ id, status: 'error', error: errorMessage(error) }),
    );
    return () => {
      active = false;
      void flush();
    };
  }, [id, flush]);

  // Autosave shortly after the last change.
  useEffect(() => {
    if (!state.resume || state.resume.id !== id) return;
    current.current = state.resume;
    if (state.resume === saved.current) return;
    setSaveState('saving');
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void flush(), 450);
  }, [state.resume, id, flush]);

  useEffect(() => {
    const save = () => void flush();
    const hidden = () => document.visibilityState === 'hidden' && save();
    window.addEventListener('pagehide', save);
    document.addEventListener('visibilitychange', hidden);
    return () => {
      window.removeEventListener('pagehide', save);
      document.removeEventListener('visibilitychange', hidden);
    };
  }, [flush]);

  // Pick up changes made elsewhere (another tab, restore, sync) when nothing is pending.
  useEffect(
    () =>
      onChange((topic) => {
        if (topic !== 'resumes' || current.current !== saved.current) return;
        void getResume(id).then((resume) => {
          if (!resume) return setLoadState({ id, status: 'missing' });
          if (current.current !== saved.current || resume.updatedAt <= savedAt.current) return;
          current.current = saved.current = resume;
          savedAt.current = resume.updatedAt;
          dispatch({ type: 'replace', resume, at: Date.now() });
        });
      }),
    [id],
  );

  const update: Update = useCallback((recipe) => dispatch({ type: 'update', recipe, at: Date.now() }), []);

  const stale = loadState.id !== id || (loadState.status === 'ready' && state.resume?.id !== id);
  return {
    resume: stale ? null : state.resume,
    status: stale ? ('loading' as const) : loadState.status,
    error: loadState.error,
    saveState,
    update,
    flush,
    undo: useCallback(() => dispatch({ type: 'undo' }), []),
    redo: useCallback(() => dispatch({ type: 'redo' }), []),
    canUndo: state.past.length > 0,
    canRedo: state.future.length > 0,
  };
}
