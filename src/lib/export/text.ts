/** Plain-text rendering, handy for pasting into online application forms. */
import type { DocumentModel } from '@/lib/templates/document';

export function renderText(model: DocumentModel): string {
  const out: string[] = [];
  for (const block of model.blocks) {
    switch (block.type) {
      case 'header': {
        if (block.name) out.push(block.name);
        if (block.headline) out.push(block.headline);
        const contacts = block.contacts.map((c) => c.text).join(' | ');
        if (contacts) out.push(contacts);
        if (block.details.length) out.push(block.details.map((c) => c.text).join(' | '));
        break;
      }
      case 'heading':
        out.push('', block.text.toLocaleUpperCase());
        break;
      case 'paragraph':
        out.push(block.text);
        if (block.spaceAfter) out.push('');
        break;
      case 'labeled':
        out.push(`${block.label}: ${block.text}`);
        break;
      case 'entry': {
        const first = [block.title, block.titleRight].filter(Boolean).join(' — ');
        const second = [block.subtitle, block.subtitleRight].filter(Boolean).join(' — ');
        if (first) out.push(first);
        if (second) out.push(second);
        break;
      }
      case 'bullets':
        out.push(...block.bullets.map((b) => `- ${b.text}`));
        break;
    }
  }
  return `${out.join('\n').replace(/\n{3,}/g, '\n\n').trim()}\n`;
}
