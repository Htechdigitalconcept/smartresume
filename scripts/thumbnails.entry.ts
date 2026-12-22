/** Loaded through Vite by thumbnails.mjs so that path aliases and font URLs resolve. */
import { createCanvas } from '@napi-rs/canvas';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { exportDocument } from '@/lib/export';
import { setFontLoader } from '@/lib/fonts/book';
import { createSampleResume } from '@/lib/model/sample';
import { buildDocument } from '@/lib/templates/document';
import { designForTemplate, TEMPLATE_LIST } from '@/lib/templates/registry';

const WIDTH = 600;

export async function renderThumbnails(root: string) {
  setFontLoader(async (_family, _style, url) => {
    const file = url.startsWith('/@fs/') ? url.slice(4) : path.join(root, url.replace(/^\//, ''));
    return new Uint8Array(await readFile(file));
  });

  for (const template of TEMPLATE_LIST) {
    const resume = createSampleResume(template.id);
    resume.design = designForTemplate(template.id, resume.design);
    const bytes = await exportDocument(buildDocument(resume), resume.design, 'pdf');
    const task = getDocument({ data: bytes, verbosity: 0 });
    const page = await (await task.promise).getPage(1);
    const scale = WIDTH / page.getViewport({ scale: 1 }).width;
    const viewport = page.getViewport({ scale });
    const canvas = createCanvas(Math.round(viewport.width), Math.round(viewport.height));
    await page.render({ canvas: canvas as unknown as HTMLCanvasElement, viewport, background: '#ffffff' }).promise;
    const image = await canvas.encode('webp', 86);
    await writeFile(path.join(root, 'public/templates', `${template.id}.webp`), image);
    await task.destroy();
    console.log(`${template.id}.webp  ${(image.length / 1024).toFixed(1)} kB`);
  }
}
