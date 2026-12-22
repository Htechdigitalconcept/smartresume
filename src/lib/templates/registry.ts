/**
 * Template definitions. Templates are declarative: the layout engine interprets them,
 * so the live preview, PDF and DOCX stay consistent. Every template is single-column —
 * the safest structure for applicant tracking systems.
 */
import type { AnyFontId } from '@/lib/fonts/catalog';
import type { DesignSettings, SectionType, TemplateId } from '@/lib/model/schema';

export interface TemplateStyle {
  header: {
    align: 'left' | 'center';
    variant: 'plain' | 'rule' | 'band';
    nameScale: number;
    nameColor: 'accent' | 'ink';
    nameUppercase: boolean;
    nameTracking: number;
    headlineColor: 'accent' | 'ink' | 'muted';
    separator: string;
  };
  heading: {
    variant: 'rule' | 'tracked' | 'centered-rules' | 'short-rule' | 'side-bar' | 'mono-rule' | 'filled';
    uppercase: boolean;
    scale: number;
    /** letter spacing in em; kept small so PDF text extraction never splits words */
    tracking: number;
    color: 'accent' | 'ink';
  };
  entry: {
    order: 'role-first' | 'org-first';
    italicSubtitle: boolean;
  };
  bullet: string;
  skills: 'labeled' | 'inline';
  headingFontId?: AnyFontId;
}

export interface TemplateDefinition {
  id: TemplateId;
  name: string;
  tagline: string;
  description: string;
  bestFor: string[];
  atsNote: string;
  defaults: Pick<DesignSettings, 'fontId' | 'fontSize' | 'accentColor' | 'sectionSpacing' | 'lineHeight' | 'marginMm'>;
  sectionOrder: SectionType[];
  style: TemplateStyle;
}

export const TEMPLATES: Record<TemplateId, TemplateDefinition> = {
  modern: {
    id: 'modern',
    name: 'Modern Professional',
    tagline: 'Clean, confident, widely suitable',
    description: 'Left-aligned header, accent section titles with fine rules and right-aligned dates.',
    bestFor: ['Most industries', 'Mid-level professionals'],
    atsNote: 'Single column, standard headings.',
    defaults: { fontId: 'inter', fontSize: 9.75, accentColor: '#2563eb', sectionSpacing: 1, lineHeight: 1.38, marginMm: 16 },
    sectionOrder: ['summary', 'experience', 'education', 'skills', 'projects', 'certifications'],
    style: {
      header: {
        align: 'left',
        variant: 'plain',
        nameScale: 2.3,
        nameColor: 'ink',
        nameUppercase: false,
        nameTracking: 0,
        headlineColor: 'accent',
        separator: '  •  ',
      },
      heading: { variant: 'rule', uppercase: true, scale: 1.08, tracking: 0.04, color: 'accent' },
      entry: { order: 'role-first', italicSubtitle: false },
      bullet: '•',
      skills: 'labeled',
    },
  },
  minimalist: {
    id: 'minimalist',
    name: 'Minimalist',
    tagline: 'Quiet typography, plenty of space',
    description: 'No rules or colour blocks — just hierarchy, letter-spaced headings and white space.',
    bestFor: ['Design', 'Consulting', 'Writers'],
    atsNote: 'Plain text structure; the most parser-friendly option.',
    defaults: { fontId: 'source-sans', fontSize: 10.5, accentColor: '#334155', sectionSpacing: 1.25, lineHeight: 1.4, marginMm: 19 },
    sectionOrder: ['summary', 'experience', 'education', 'skills', 'projects', 'certifications'],
    style: {
      header: {
        align: 'left',
        variant: 'plain',
        nameScale: 2.2,
        nameColor: 'ink',
        nameUppercase: false,
        nameTracking: 0,
        headlineColor: 'muted',
        separator: '  |  ',
      },
      heading: { variant: 'tracked', uppercase: true, scale: 0.95, tracking: 0.08, color: 'accent' },
      entry: { order: 'role-first', italicSubtitle: false },
      bullet: '–',
      skills: 'inline',
    },
  },
  executive: {
    id: 'executive',
    name: 'Corporate Executive',
    tagline: 'Formal serif for leadership roles',
    description: 'Centered header, small-capital headings framed by rules, employer-first entries.',
    bestFor: ['Senior leadership', 'Banking', 'Public sector'],
    atsNote: 'Single column with conventional headings.',
    defaults: { fontId: 'source-serif', fontSize: 10, accentColor: '#1e3a5f', sectionSpacing: 1.05, lineHeight: 1.36, marginMm: 18 },
    sectionOrder: ['summary', 'skills', 'experience', 'education', 'certifications', 'awards'],
    style: {
      header: {
        align: 'center',
        variant: 'rule',
        nameScale: 2.25,
        nameColor: 'accent',
        nameUppercase: true,
        nameTracking: 0.06,
        headlineColor: 'ink',
        separator: '  |  ',
      },
      heading: { variant: 'centered-rules', uppercase: true, scale: 1.05, tracking: 0.06, color: 'accent' },
      entry: { order: 'org-first', italicSubtitle: true },
      bullet: '•',
      skills: 'inline',
    },
  },
  graduate: {
    id: 'graduate',
    name: 'Graduate / Entry-Level',
    tagline: 'Education and projects up front',
    description: 'Leads with education and projects — ideal when your experience is still growing.',
    bestFor: ['Students', 'NYSC corps members', 'Internships'],
    atsNote: 'Single column; education placed first by default.',
    defaults: { fontId: 'plex-sans', fontSize: 10, accentColor: '#0f766e', sectionSpacing: 1.05, lineHeight: 1.38, marginMm: 16 },
    sectionOrder: ['summary', 'education', 'projects', 'experience', 'skills', 'volunteer', 'certifications', 'awards'],
    style: {
      header: {
        align: 'center',
        variant: 'plain',
        nameScale: 2.25,
        nameColor: 'accent',
        nameUppercase: false,
        nameTracking: 0,
        headlineColor: 'ink',
        separator: '  •  ',
      },
      heading: { variant: 'short-rule', uppercase: true, scale: 1.05, tracking: 0.04, color: 'ink' },
      entry: { order: 'role-first', italicSubtitle: true },
      bullet: '•',
      skills: 'labeled',
    },
  },
  creative: {
    id: 'creative',
    name: 'Creative Professional',
    tagline: 'A bold colour header with tidy content',
    description: 'Accent header band and side markers give personality without breaking parsing.',
    bestFor: ['Marketing', 'Media', 'Design'],
    atsNote: 'The colour band is decoration only; text remains selectable and in order.',
    defaults: { fontId: 'source-sans', fontSize: 10.5, accentColor: '#7c3aed', sectionSpacing: 1.05, lineHeight: 1.38, marginMm: 16 },
    sectionOrder: ['summary', 'experience', 'projects', 'skills', 'education', 'awards'],
    style: {
      header: {
        align: 'left',
        variant: 'band',
        nameScale: 2.5,
        nameColor: 'ink',
        nameUppercase: false,
        nameTracking: 0,
        headlineColor: 'ink',
        separator: '  •  ',
      },
      heading: { variant: 'side-bar', uppercase: false, scale: 1.25, tracking: 0, color: 'ink' },
      entry: { order: 'role-first', italicSubtitle: false },
      bullet: '•',
      skills: 'labeled',
    },
  },
  technical: {
    id: 'technical',
    name: 'Technical / Developer',
    tagline: 'Skills first, projects with their stacks',
    description: 'Monospace headings, categorised skills near the top and project tech stacks.',
    bestFor: ['Software engineers', 'Data', 'DevOps'],
    atsNote: 'Standard heading words, single column.',
    defaults: { fontId: 'plex-sans', fontSize: 9.5, accentColor: '#0e7490', sectionSpacing: 0.95, lineHeight: 1.36, marginMm: 14 },
    sectionOrder: ['summary', 'skills', 'experience', 'projects', 'education', 'certifications'],
    style: {
      header: {
        align: 'left',
        variant: 'rule',
        nameScale: 2.2,
        nameColor: 'ink',
        nameUppercase: false,
        nameTracking: 0,
        headlineColor: 'accent',
        separator: '  |  ',
      },
      heading: { variant: 'mono-rule', uppercase: true, scale: 1, tracking: 0, color: 'accent' },
      entry: { order: 'role-first', italicSubtitle: false },
      bullet: '•',
      skills: 'labeled',
      headingFontId: 'jetbrains-mono',
    },
  },
  academic: {
    id: 'academic',
    name: 'Academic',
    tagline: 'For research, teaching and publications',
    description: 'Classic serif CV layout with education and publications leading.',
    bestFor: ['Lecturers', 'Researchers', 'PhD applications'],
    atsNote: 'Single column CV; multiple pages are expected.',
    defaults: { fontId: 'garamond', fontSize: 11, accentColor: '#7f1d1d', sectionSpacing: 1, lineHeight: 1.3, marginMm: 20 },
    sectionOrder: ['summary', 'education', 'publications', 'experience', 'projects', 'awards', 'certifications', 'skills', 'languages'],
    style: {
      header: {
        align: 'center',
        variant: 'plain',
        nameScale: 2,
        nameColor: 'ink',
        nameUppercase: false,
        nameTracking: 0,
        headlineColor: 'muted',
        separator: '  •  ',
      },
      heading: { variant: 'rule', uppercase: true, scale: 1.02, tracking: 0.05, color: 'accent' },
      entry: { order: 'role-first', italicSubtitle: true },
      bullet: '•',
      skills: 'labeled',
    },
  },
  international: {
    id: 'international',
    name: 'International / Remote',
    tagline: 'Time zone, availability and languages visible',
    description: 'Highlights work authorisation, time zone and remote availability for global employers.',
    bestFor: ['Remote roles', 'Relocation', 'Freelancers'],
    atsNote: 'Single column; standard headings.',
    defaults: { fontId: 'inter', fontSize: 9.75, accentColor: '#047857', sectionSpacing: 1, lineHeight: 1.38, marginMm: 16 },
    sectionOrder: ['summary', 'skills', 'experience', 'projects', 'education', 'certifications', 'languages'],
    style: {
      header: {
        align: 'left',
        variant: 'rule',
        nameScale: 2.25,
        nameColor: 'ink',
        nameUppercase: false,
        nameTracking: 0,
        headlineColor: 'accent',
        separator: '  •  ',
      },
      heading: { variant: 'filled', uppercase: true, scale: 1.02, tracking: 0.04, color: 'accent' },
      entry: { order: 'role-first', italicSubtitle: false },
      bullet: '•',
      skills: 'labeled',
    },
  },
};

export const TEMPLATE_LIST = Object.values(TEMPLATES);

/** Design settings for switching templates: keeps paper size and date format. */
export function designForTemplate(templateId: TemplateId, current: DesignSettings): DesignSettings {
  return { ...current, ...TEMPLATES[templateId].defaults, templateId };
}
