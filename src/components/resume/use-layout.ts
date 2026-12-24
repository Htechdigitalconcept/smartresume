import { useEffect, useState } from 'react';
import { loadFontBook, type FaceKey, type FontBook } from '@/lib/fonts/book';
import { layoutWithBook } from '@/lib/layout/engine';
import type { LayoutResult } from '@/lib/layout/types';
import type { DesignSettings } from '@/lib/model/schema';
import { documentText, type DocumentModel } from '@/lib/templates/document';
import { TEMPLATES } from '@/lib/templates/registry';
import { errorMessage } from '@/lib/utils';

export const cssFamily = (key: FaceKey) => `sr-${key.replace(':', '-')}`;

const registered = new Map<FaceKey, Promise<unknown>>();

/** Makes the exact font bytes used for layout available to the SVG preview. */
function registerFaces(book: FontBook) {
  return Promise.all(
    book.loadedFaces().map((face) => {
      let promise = registered.get(face.key);
      if (!promise) {
        promise = new FontFace(cssFamily(face.key), face.data as BufferSource).load().then((loaded) => document.fonts.add(loaded));
        registered.set(face.key, promise);
      }
      return promise;
    }),
  );
}

export async function computeLayout(model: DocumentModel, design: DesignSettings): Promise<LayoutResult> {
  const headingFont = TEMPLATES[design.templateId].style.headingFontId;
  const book = await loadFontBook(headingFont ? [design.fontId, headingFont] : [design.fontId], documentText(model));
  await registerFaces(book);
  return layoutWithBook(model, design, book);
}

export function useLayout(model: DocumentModel | null, design: DesignSettings | null, delay = 140) {
  const [state, setState] = useState<{ layout: LayoutResult | null; error: string | null }>({ layout: null, error: null });
  const key = model && design ? JSON.stringify([model, design]) : '';

  useEffect(() => {
    if (!key) return;
    let active = true;
    const [m, d] = JSON.parse(key) as [DocumentModel, DesignSettings];
    const timer = setTimeout(() => {
      computeLayout(m, d).then(
        (layout) => active && setState({ layout, error: null }),
        (error: unknown) => active && setState((s) => ({ layout: s.layout, error: errorMessage(error) })),
      );
    }, delay);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [key, delay]);

  return state;
}
