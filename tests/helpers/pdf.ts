/** Extracts text from PDF bytes the way an ATS would: through a PDF text parser. */
export async function extractPdf(bytes: Uint8Array) {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const task = pdfjs.getDocument({ data: bytes.slice(), verbosity: 0 });
  const pdf = await task.promise;
  const pages: string[] = [];
  const links: string[] = [];
  for (let n = 1; n <= pdf.numPages; n++) {
    const page = await pdf.getPage(n);
    const content = await page.getTextContent();
    pages.push(
      content.items
        .map((item) => ('str' in item ? item.str + (item.hasEOL ? '\n' : '') : ''))
        .join(''),
    );
    for (const annotation of await page.getAnnotations()) if (annotation.url) links.push(annotation.url);
  }
  const info = (await pdf.getMetadata()).info as Record<string, string>;
  await task.destroy();
  return { numPages: pages.length, pages, text: pages.join('\n'), links, info };
}
