/**
 * Turns resume data + template into a semantic document. The PDF/preview layout engine,
 * DOCX exporter and plain-text exporter all consume this, so content stays consistent.
 */
import { formatDate, formatRange } from '@/lib/model/dates';
import { nyscLine } from '@/lib/model/nysc';
import type { DesignSettings, Profile, Resume, Section } from '@/lib/model/schema';
import { TEMPLATES, type TemplateDefinition } from './registry';

export interface ContactItem {
  kind: 'email' | 'phone' | 'location' | 'link' | 'text';
  text: string;
  href?: string;
}

export interface SourceRef {
  sectionId: string;
  itemId?: string;
}

export type Block =
  | { type: 'header'; name: string; headline: string; contacts: ContactItem[]; details: ContactItem[] }
  | ({ type: 'heading'; text: string } & SourceRef)
  | ({ type: 'paragraph'; text: string; italic?: boolean; muted?: boolean; spaceAfter?: number; link?: ContactItem } & SourceRef)
  | ({
      type: 'entry';
      title: string;
      titleRight: string;
      subtitle: string;
      subtitleRight: string;
      subtitleLink?: ContactItem;
      compact?: boolean;
    } & SourceRef)
  | ({ type: 'bullets'; bullets: { id: string; text: string }[] } & SourceRef)
  | ({ type: 'labeled'; label: string; text: string } & SourceRef);

export interface DocumentModel {
  title: string;
  author: string;
  blocks: Block[];
}

export function normalizeUrl(value: string): string {
  const v = value.trim();
  if (!v) return '';
  if (/^(https?:|mailto:|tel:)/i.test(v)) return v;
  return `https://${v.replace(/^\/+/, '')}`;
}

export const displayUrl = (value: string) =>
  value
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/^www\./i, '')
    .replace(/\/+$/, '');

export function contactItems(profile: Profile): ContactItem[] {
  const items: ContactItem[] = [];
  const push = (item: ContactItem) => item.text.trim() && items.push({ ...item, text: item.text.trim() });
  push({ kind: 'email', text: profile.email, href: profile.email ? `mailto:${profile.email.trim()}` : undefined });
  push({ kind: 'phone', text: profile.phone, href: profile.phone ? `tel:${profile.phone.replace(/[^\d+]/g, '')}` : undefined });
  push({ kind: 'location', text: profile.location });
  for (const url of [profile.linkedin, profile.github, profile.portfolio, profile.website]) {
    if (url.trim()) push({ kind: 'link', text: displayUrl(url), href: normalizeUrl(url) });
  }
  return items;
}

export function detailItems(profile: Profile): ContactItem[] {
  const items: ContactItem[] = [];
  const nysc = nyscLine(profile);
  if (nysc) items.push({ kind: 'text', text: nysc });
  if (profile.timezone.trim()) items.push({ kind: 'text', text: `Time zone: ${profile.timezone.trim()}` });
  if (profile.availability.trim()) items.push({ kind: 'text', text: profile.availability.trim() });
  if (profile.workAuthorization.trim()) items.push({ kind: 'text', text: profile.workAuthorization.trim() });
  for (const extra of profile.extras) {
    const label = extra.label.trim();
    const value = extra.value.trim();
    if (value) items.push({ kind: 'text', text: label ? `${label}: ${value}` : value });
  }
  return items;
}

const joinNonEmpty = (parts: (string | undefined)[], sep = ' · ') => parts.map((p) => p?.trim()).filter(Boolean).join(sep);

function degreeLine(degree: string, field: string): string {
  const d = degree.trim();
  const f = field.trim();
  if (!f) return d;
  if (!d) return f;
  if (d.toLowerCase().includes(f.toLowerCase())) return d;
  // Spelled-out degrees read "Bachelor of Science in Economics"; abbreviations read "B.Sc. Economics".
  if (/\b(in|of)$/i.test(d)) return `${d} ${f}`;
  return /\b(bachelor|master|doctor|diploma|degree|associate)/i.test(d) ? `${d} in ${f}` : `${d} ${f}`;
}

function sectionBlocks(section: Section, design: DesignSettings, template: TemplateDefinition): Block[] {
  const fmt = design.dateFormat;
  const out: Block[] = [];
  const sectionId = section.id;
  const orgFirst = template.style.entry.order === 'org-first';
  const bulletsOf = (itemId: string, list: { id: string; text: string }[]) => {
    const bullets = list.filter((b) => b.text.trim()).map((b) => ({ id: b.id, text: b.text.trim() }));
    if (bullets.length) out.push({ type: 'bullets', sectionId, itemId, bullets });
  };

  switch (section.type) {
    case 'summary': {
      for (const part of section.content.split(/\n+/)) {
        if (part.trim()) out.push({ type: 'paragraph', sectionId, text: part.trim() });
      }
      break;
    }
    case 'experience':
    case 'volunteer': {
      for (const item of section.items) {
        if (!item.title.trim() && !item.organization.trim() && !item.bullets.some((b) => b.text.trim())) continue;
        const dates = formatRange(item, fmt);
        out.push(
          orgFirst
            ? {
                type: 'entry',
                sectionId,
                itemId: item.id,
                title: item.organization.trim() || item.title.trim(),
                titleRight: item.location.trim(),
                subtitle: item.organization.trim() ? item.title.trim() : '',
                subtitleRight: dates,
              }
            : {
                type: 'entry',
                sectionId,
                itemId: item.id,
                title: item.title.trim() || item.organization.trim(),
                titleRight: dates,
                subtitle: joinNonEmpty([item.title.trim() ? item.organization : '', item.location]),
                subtitleRight: '',
              },
        );
        bulletsOf(item.id, item.bullets);
      }
      break;
    }
    case 'education': {
      for (const item of section.items) {
        const degree = degreeLine(item.degree, item.field);
        if (!degree && !item.school.trim()) continue;
        const dates = formatRange(item, fmt);
        out.push(
          orgFirst
            ? {
                type: 'entry',
                sectionId,
                itemId: item.id,
                title: item.school.trim() || degree,
                titleRight: item.location.trim(),
                subtitle: joinNonEmpty([item.school.trim() ? degree : '', item.grade]),
                subtitleRight: dates,
              }
            : {
                type: 'entry',
                sectionId,
                itemId: item.id,
                title: degree || item.school.trim(),
                titleRight: dates,
                subtitle: joinNonEmpty([degree ? item.school : '', item.location, item.grade]),
                subtitleRight: '',
              },
        );
        bulletsOf(item.id, item.bullets);
      }
      break;
    }
    case 'skills': {
      for (const group of section.items) {
        const skills = group.skills.map((s) => s.trim()).filter(Boolean);
        if (!skills.length) continue;
        if (group.name.trim()) {
          out.push({ type: 'labeled', sectionId, itemId: group.id, label: group.name.trim(), text: skills.join(', ') });
        } else {
          const sep = template.style.skills === 'inline' ? '  •  ' : ', ';
          out.push({ type: 'paragraph', sectionId, itemId: group.id, text: skills.join(sep) });
        }
      }
      break;
    }
    case 'projects': {
      for (const item of section.items) {
        if (!item.name.trim() && !item.bullets.some((b) => b.text.trim())) continue;
        const link = item.link.trim();
        out.push({
          type: 'entry',
          sectionId,
          itemId: item.id,
          title: joinNonEmpty([item.name, item.role], ' — '),
          titleRight: formatRange(item, fmt),
          subtitle: item.technologies.map((t) => t.trim()).filter(Boolean).join(', '),
          subtitleRight: link ? displayUrl(link) : '',
          subtitleLink: link ? { kind: 'link', text: displayUrl(link), href: normalizeUrl(link) } : undefined,
        });
        bulletsOf(item.id, item.bullets);
      }
      break;
    }
    case 'certifications': {
      for (const item of section.items) {
        if (!item.name.trim()) continue;
        const link = item.link.trim();
        out.push({
          type: 'entry',
          compact: true,
          sectionId,
          itemId: item.id,
          title: item.name.trim(),
          titleRight: formatDate(item.date, fmt),
          subtitle: joinNonEmpty([
            item.issuer,
            item.credentialId.trim() ? `ID: ${item.credentialId.trim()}` : '',
            item.expires.trim() ? `Expires ${formatDate(item.expires, fmt)}` : '',
          ]),
          subtitleRight: link ? displayUrl(link) : '',
          subtitleLink: link ? { kind: 'link', text: displayUrl(link), href: normalizeUrl(link) } : undefined,
        });
      }
      break;
    }
    case 'languages': {
      const list = section.items
        .filter((l) => l.name.trim())
        .map((l) => (l.level.trim() ? `${l.name.trim()} (${l.level.trim()})` : l.name.trim()));
      if (list.length) out.push({ type: 'paragraph', sectionId, text: list.join('  •  ') });
      break;
    }
    case 'awards': {
      for (const item of section.items) {
        if (!item.title.trim()) continue;
        out.push({
          type: 'entry',
          compact: true,
          sectionId,
          itemId: item.id,
          title: item.title.trim(),
          titleRight: formatDate(item.date, fmt),
          subtitle: item.issuer.trim(),
          subtitleRight: '',
        });
        if (item.description.trim()) out.push({ type: 'paragraph', sectionId, itemId: item.id, text: item.description.trim() });
      }
      break;
    }
    case 'publications': {
      for (const item of section.items) {
        if (!item.title.trim()) continue;
        const date = formatDate(item.date, 'yyyy');
        const head = joinNonEmpty([item.authors, date ? `(${date})` : ''], ' ');
        const citation = [head, item.title.trim(), item.venue.trim()]
          .filter(Boolean)
          .map((p) => p.replace(/\.$/, ''))
          .join('. ');
        const link = item.link.trim();
        out.push({
          type: 'paragraph',
          sectionId,
          itemId: item.id,
          text: `${citation}.${link ? ` ${displayUrl(link)}` : ''}`,
          link: link ? { kind: 'link', text: displayUrl(link), href: normalizeUrl(link) } : undefined,
        });
        if (item.description.trim()) {
          out.push({ type: 'paragraph', sectionId, itemId: item.id, text: item.description.trim(), muted: true });
        }
      }
      break;
    }
    case 'custom': {
      for (const item of section.items) {
        const hasBullets = item.bullets.some((b) => b.text.trim());
        if (!item.heading.trim() && !item.subheading.trim() && !hasBullets) continue;
        if (item.heading.trim() || item.subheading.trim() || item.date.trim()) {
          out.push({
            type: 'entry',
            sectionId,
            itemId: item.id,
            title: item.heading.trim(),
            titleRight: formatDate(item.date, fmt),
            subtitle: item.subheading.trim(),
            subtitleRight: '',
          });
        }
        bulletsOf(item.id, item.bullets);
      }
      break;
    }
  }
  return out;
}

export function buildDocument(resume: Resume): DocumentModel {
  const template = TEMPLATES[resume.design.templateId];
  const name = resume.profile.fullName.trim();
  const blocks: Block[] = [
    {
      type: 'header',
      name,
      headline: resume.profile.headline.trim(),
      contacts: contactItems(resume.profile),
      details: detailItems(resume.profile),
    },
  ];
  for (const section of resume.sections) {
    if (!section.visible) continue;
    const body = sectionBlocks(section, resume.design, template);
    if (!body.length) continue;
    blocks.push({ type: 'heading', sectionId: section.id, text: section.title.trim() || section.type }, ...body);
  }
  return { title: name ? `${name} — Resume` : 'Resume', author: name, blocks };
}

/** All text in a document, used to decide which fonts must be loaded. */
export function documentText(model: DocumentModel): string {
  const parts: string[] = [model.title];
  const walk = (value: unknown) => {
    if (typeof value === 'string') parts.push(value);
    else if (Array.isArray(value)) value.forEach(walk);
    else if (value && typeof value === 'object') Object.values(value).forEach(walk);
  };
  walk(model.blocks);
  return `${parts.join(' ')} •–—|…`;
}
