import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { setFontLoader } from '@/lib/fonts/book';

const root = path.resolve(import.meta.dirname, '../..');

/** Read bundled fonts from disk instead of fetching them over HTTP. */
export function useNodeFonts() {
  setFontLoader(async (_family, _style, url) => {
    const file = url.startsWith('/@fs/') ? url.slice(4) : path.join(root, url.replace(/^\//, ''));
    return new Uint8Array(await readFile(file));
  });
}
