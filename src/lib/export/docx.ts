/**
 * Word export. Uses real heading styles, list numbering and right tab stops (no tables
 * or text boxes), which keeps the file easy to edit and easy for ATS parsers to read.
 */
import type { IParagraphOptions, ParagraphChild } from 'docx';
import { FONT_FAMILIES } from '@/lib/fonts/catalog';
import { readableOnWhite, tint } from '@/lib/layout/color';
import { PAPER_SIZES } from '@/lib/layout/types';
import type { DesignSettings } from '@/lib/model/schema';
import type { Block, ContactItem, DocumentModel } from '@/lib/templates/document';
import { TEMPLATES } from '@/lib/templates/registry';

const hex = (c: string) => c.replace('#', '').toUpperCase();

export async function buildDocx(model: DocumentModel, design: DesignSettings) {
  const d = await import('docx');
  const template = TEMPLATES[design.templateId];
  const font = FONT_FAMILIES[design.fontId].docxName;
  const accent = readableOnWhite(design.accentColor, 3.6);
  const half = (pt: number) => Math.round(pt * 2); // DOCX sizes are half-points
  const twips = (pt: number) => Math.round(pt * 20);
  const paper = PAPER_SIZES[design.paperSize];
  const margin = d.convertMillimetersToTwip(design.marginMm);
  const contentWidth = twips(paper.width) - margin * 2;
  const size = design.fontSize;
  const centered = template.style.header.align === 'center';
  const align = centered ? d.AlignmentType.CENTER : d.AlignmentType.LEFT;

  const run = (text: string, options: Record<string, unknown> = {}) => new d.TextRun({ text, ...options });
  const link = (item: ContactItem, options: Record<string, unknown> = {}): ParagraphChild =>
    item.href
      ? new d.ExternalHyperlink({ link: item.href, children: [run(item.text, options)] })
      : run(item.text, options);
  const withSeparators = (items: ContactItem[], separator: string, options: Record<string, unknown>) =>
    items.flatMap((item, i) => (i ? [run(separator, options), link(item, options)] : [link(item, options)]));

  /** Left text plus a right-aligned note on the same line using a tab stop. */
  const split = (left: ParagraphChild[], right: ParagraphChild[] | null, extra: Partial<IParagraphOptions> = {}) =>
    new d.Paragraph({
      ...extra,
      tabStops: right ? [{ type: d.TabStopType.RIGHT, position: contentWidth }] : undefined,
      children: right ? [...left, new d.TextRun({ children: [new d.Tab()] }), ...right] : left,
    });

  const children: InstanceType<typeof d.Paragraph>[] = [];
  const headingStyle = template.style.heading;

  for (const block of model.blocks as Block[]) {
    switch (block.type) {
      case 'header': {
        if (block.name) {
          children.push(new d.Paragraph({ style: 'Title', alignment: align, children: [run(block.name)] }));
        }
        if (block.headline) {
          children.push(
            new d.Paragraph({
              alignment: align,
              spacing: { after: twips(size * 0.2) },
              children: [run(block.headline, { size: half(size * 1.2), color: hex(accent) })],
            }),
          );
        }
        const muted = { size: half(size * 0.93), color: '4B5563' };
        for (const group of [block.contacts, block.details]) {
          if (group.length) {
            children.push(
              new d.Paragraph({ alignment: align, children: withSeparators(group, template.style.header.separator, muted) }),
            );
          }
        }
        break;
      }
      case 'heading':
        children.push(
          new d.Paragraph({
            heading: d.HeadingLevel.HEADING_1,
            alignment: headingStyle.variant === 'centered-rules' ? d.AlignmentType.CENTER : d.AlignmentType.LEFT,
            children: [run(block.text)],
          }),
        );
        break;
      case 'paragraph': {
        const options = { italics: block.italic, color: block.muted ? '4B5563' : undefined };
        const linkAt = block.link ? block.text.lastIndexOf(block.link.text) : -1;
        const runs: ParagraphChild[] =
          block.link && linkAt >= 0
            ? [
                run(block.text.slice(0, linkAt), options),
                link(block.link, { ...options, style: 'Hyperlink' }),
                run(block.text.slice(linkAt + block.link.text.length), options),
              ]
            : [run(block.text, options)];
        children.push(
          new d.Paragraph({
            spacing: { after: twips((block.spaceAfter ?? 0.2) * size) },
            children: runs,
          }),
        );
        break;
      }
      case 'labeled':
        children.push(new d.Paragraph({ children: [run(`${block.label}: `, { bold: true }), run(block.text)] }));
        break;
      case 'entry': {
        const meta = { color: '4B5563', size: half(size * 0.92) };
        children.push(
          split(
            [run(block.title, { bold: true, color: '111827' })],
            block.titleRight ? [run(block.titleRight, meta)] : null,
            { heading: d.HeadingLevel.HEADING_2, keepNext: true },
          ),
        );
        if (block.subtitle || block.subtitleRight) {
          const right = block.subtitleRight
            ? [block.subtitleLink ? link(block.subtitleLink, { ...meta, color: hex(accent) }) : run(block.subtitleRight, meta)]
            : null;
          children.push(
            split(
              block.subtitle ? [run(block.subtitle, { italics: template.style.entry.italicSubtitle })] : [],
              right,
              { keepNext: true },
            ),
          );
        }
        break;
      }
      case 'bullets':
        for (const bullet of block.bullets) {
          children.push(new d.Paragraph({ numbering: { reference: 'resume-bullets', level: 0 }, children: [run(bullet.text)] }));
        }
        break;
    }
  }

  const headingBorder =
    headingStyle.variant === 'rule' || headingStyle.variant === 'mono-rule' || headingStyle.variant === 'centered-rules'
      ? { bottom: { style: d.BorderStyle.SINGLE, size: 6, space: 2, color: hex(tint(accent, 0.55)) } }
      : headingStyle.variant === 'side-bar'
        ? { left: { style: d.BorderStyle.SINGLE, size: 24, space: 6, color: hex(accent) } }
        : undefined;

  const nameColor = template.style.header.nameColor === 'accent' ? accent : '#111827';

  return new d.Document({
    creator: model.author || 'SmartResume',
    title: model.title,
    description: 'Resume created with SmartResume',
    styles: {
      default: {
        document: {
          run: { font, size: half(size), color: '1F2937' },
          paragraph: { spacing: { line: Math.round(240 * (design.lineHeight - 0.15)), after: 0 } },
        },
      },
      paragraphStyles: [
        {
          id: 'Title',
          name: 'Title',
          basedOn: 'Normal',
          next: 'Normal',
          quickFormat: true,
          run: {
            size: half(size * template.style.header.nameScale),
            bold: true,
            color: hex(nameColor),
            allCaps: template.style.header.nameUppercase,
          },
        },
        {
          id: 'Heading1',
          name: 'Heading 1',
          basedOn: 'Normal',
          next: 'Normal',
          quickFormat: true,
          run: {
            size: half(size * headingStyle.scale * 1.05),
            bold: true,
            color: hex(headingStyle.color === 'accent' ? accent : '#111827'),
            allCaps: headingStyle.uppercase,
            characterSpacing: twips(headingStyle.tracking * size),
          },
          paragraph: {
            spacing: { before: twips(size * 1.1 * design.sectionSpacing), after: twips(size * 0.35) },
            border: headingBorder,
            shading:
              headingStyle.variant === 'filled'
                ? { type: d.ShadingType.CLEAR, color: 'auto', fill: hex(tint(accent, 0.9)) }
                : undefined,
            keepNext: true,
            outlineLevel: 0,
          },
        },
        {
          id: 'Heading2',
          name: 'Heading 2',
          basedOn: 'Normal',
          next: 'Normal',
          quickFormat: true,
          run: { size: half(size * 1.03), bold: true, color: '111827' },
          paragraph: { spacing: { before: twips(size * 0.55 * design.sectionSpacing) }, keepNext: true, outlineLevel: 1 },
        },
      ],
    },
    numbering: {
      config: [
        {
          reference: 'resume-bullets',
          levels: [
            {
              level: 0,
              format: d.LevelFormat.BULLET,
              text: template.style.bullet,
              alignment: d.AlignmentType.LEFT,
              style: { paragraph: { indent: { left: twips(size * 1.4), hanging: twips(size * 1.1) } } },
            },
          ],
        },
      ],
    },
    sections: [
      {
        properties: {
          page: {
            size: { width: twips(paper.width), height: twips(paper.height) },
            margin: { top: margin, bottom: margin, left: margin, right: margin },
          },
        },
        children,
      },
    ],
  });
}

export async function renderDocx(model: DocumentModel, design: DesignSettings): Promise<Uint8Array> {
  const { Packer } = await import('docx');
  const document = await buildDocx(model, design);
  return new Uint8Array(await Packer.toArrayBuffer(document));
}
