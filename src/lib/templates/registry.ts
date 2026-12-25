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
  classic: {
    id: 'classic',
    name: 'Classic Corporate',
    tagline: 'Harvard / Wall Street style',
    description: 'Centered serif header, crisp horizontal rules under uppercase headings, organization-first layout built to fit experience cleanly.',
    bestFor: ['Banking', 'Finance', 'Law', 'Consulting'],
    atsNote: 'Single column, traditional serif hierarchy, maximum parser compatibility.',
    defaults: { fontId: 'garamond', fontSize: 10, accentColor: '#1e293b', sectionSpacing: 0.9, lineHeight: 1.32, marginMm: 14 },
    sectionOrder: ['summary', 'experience', 'education', 'certifications', 'skills', 'projects'],
    style: {
      header: {
        align: 'center',
        variant: 'rule',
        nameScale: 2.15,
        nameColor: 'ink',
        nameUppercase: true,
        nameTracking: 0.06,
        headlineColor: 'muted',
        separator: '  |  ',
      },
      heading: { variant: 'rule', uppercase: true, scale: 1.02, tracking: 0.05, color: 'ink' },
      entry: { order: 'org-first', italicSubtitle: true },
      bullet: '•',
      skills: 'inline',
    },
  },
  compact: {
    id: 'compact',
    name: 'Compact One-Page',
    tagline: 'Fits more without crowding',
    description: 'Tight margins and crisp sans-serif hierarchy designed to keep strong experience on a single page.',
    bestFor: ['Tech', 'Startups', 'Sales', 'Early-to-mid career'],
    atsNote: 'Single column, standard headings, clean reading order.',
    defaults: { fontId: 'inter', fontSize: 9, accentColor: '#0f172a', sectionSpacing: 0.78, lineHeight: 1.28, marginMm: 12 },
    sectionOrder: ['summary', 'experience', 'skills', 'projects', 'education', 'certifications'],
    style: {
      header: {
        align: 'left',
        variant: 'plain',
        nameScale: 2.0,
        nameColor: 'ink',
        nameUppercase: false,
        nameTracking: 0,
        headlineColor: 'muted',
        separator: '  •  ',
      },
      heading: { variant: 'short-rule', uppercase: true, scale: 0.98, tracking: 0.04, color: 'ink' },
      entry: { order: 'role-first', italicSubtitle: false },
      bullet: '•',
      skills: 'inline',
    },
  },
  public: {
    id: 'public',
    name: 'Healthcare & Public Sector',
    tagline: 'Credentials and licenses up front',
    description: 'Places certifications and licenses near the top with calm teal accents and generous line spacing.',
    bestFor: ['Healthcare', 'NGOs', 'Government', 'Education'],
    atsNote: 'Single column; standard section headings with clear visual rhythm.',
    defaults: { fontId: 'source-sans', fontSize: 10, accentColor: '#0f766e', sectionSpacing: 1.1, lineHeight: 1.4, marginMm: 16 },
    sectionOrder: ['summary', 'certifications', 'experience', 'education', 'skills', 'languages'],
    style: {
      header: {
        align: 'left',
        variant: 'rule',
        nameScale: 2.2,
        nameColor: 'accent',
        nameUppercase: false,
        nameTracking: 0,
        headlineColor: 'ink',
        separator: '  •  ',
      },
      heading: { variant: 'rule', uppercase: true, scale: 1.04, tracking: 0.03, color: 'accent' },
      entry: { order: 'role-first', italicSubtitle: false },
      bullet: '•',
      skills: 'labeled',
    },
  },
  ledger: {
    id: 'ledger',
    name: 'Bold Ledger',
    tagline: 'High contrast with side-bar headings',
    description: 'Left-aligned header with a clean rule, high-contrast dark headings with accent side bars and inline skills.',
    bestFor: ['Operations', 'Project Management', 'Product', 'Engineering Managers'],
    atsNote: 'Single column, standard text layer, zero tables or columns.',
    defaults: { fontId: 'plex-sans', fontSize: 9.75, accentColor: '#1d4ed8', sectionSpacing: 1.0, lineHeight: 1.36, marginMm: 15 },
    sectionOrder: ['summary', 'experience', 'skills', 'projects', 'education', 'certifications'],
    style: {
      header: {
        align: 'left',
        variant: 'rule',
        nameScale: 2.35,
        nameColor: 'ink',
        nameUppercase: false,
        nameTracking: 0,
        headlineColor: 'accent',
        separator: '  |  ',
      },
      heading: { variant: 'side-bar', uppercase: true, scale: 1.04, tracking: 0.04, color: 'ink' },
      entry: { order: 'role-first', italicSubtitle: false },
      bullet: '•',
      skills: 'inline',
    },
  },
  translator: {
    id: 'translator',
    name: 'Translator & Interpreter',
    tagline: 'Language pairs and CAT tools up front',
    description: 'Highlights working languages, specialisation domains, CAT tools, and credentials for agencies and in-house roles.',
    bestFor: ['Translators', 'Interpreters', 'Localisation', 'Subtitling'],
    atsNote: 'Single column, standard headings, parser-friendly language section.',
    defaults: { fontId: 'inter', fontSize: 9.75, accentColor: '#4f46e5', sectionSpacing: 1.0, lineHeight: 1.38, marginMm: 16 },
    sectionOrder: ['summary', 'languages', 'skills', 'experience', 'certifications', 'projects', 'education'],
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
      heading: { variant: 'rule', uppercase: true, scale: 1.04, tracking: 0.04, color: 'accent' },
      entry: { order: 'role-first', italicSubtitle: false },
      bullet: '•',
      skills: 'labeled',
    },
  },
  editorial: {
    id: 'editorial',
    name: 'Literary & Editorial Translator',
    tagline: 'Refined serif for published translations',
    description: 'Classic serif layout spotlighting language pairs, translated works, publications, and editorial experience.',
    bestFor: ['Literary translation', 'Editors', 'Copywriters', 'Publishing'],
    atsNote: 'Single column, clean text layer, ideal for agency and publisher submissions.',
    defaults: { fontId: 'source-serif', fontSize: 10, accentColor: '#7c2d12', sectionSpacing: 1.1, lineHeight: 1.4, marginMm: 17 },
    sectionOrder: ['summary', 'languages', 'projects', 'experience', 'publications', 'education', 'certifications'],
    style: {
      header: {
        align: 'center',
        variant: 'plain',
        nameScale: 2.2,
        nameColor: 'ink',
        nameUppercase: false,
        nameTracking: 0.02,
        headlineColor: 'accent',
        separator: '  ·  ',
      },
      heading: { variant: 'centered-rules', uppercase: true, scale: 1.0, tracking: 0.05, color: 'ink' },
      entry: { order: 'role-first', italicSubtitle: true },
      bullet: '•',
      skills: 'inline',
    },
  },
  bold: {
    id: 'bold',
    name: 'Bold Band',
    tagline: 'Colour-block header that commands attention',
    description: 'A deep amber header band with side-bar section headings — confident colour, tidy single-column text.',
    bestFor: ['Sales', 'Hospitality', 'Business development'],
    atsNote: 'The colour band is decoration only; all text stays selectable and in reading order.',
    defaults: { fontId: 'noto-sans', fontSize: 10, accentColor: '#92400e', sectionSpacing: 1, lineHeight: 1.36, marginMm: 15 },
    sectionOrder: ['summary', 'experience', 'skills', 'projects', 'education', 'certifications'],
    style: {
      header: {
        align: 'left',
        variant: 'band',
        nameScale: 2.4,
        nameColor: 'ink',
        nameUppercase: false,
        nameTracking: 0,
        headlineColor: 'ink',
        separator: '  •  ',
      },
      heading: { variant: 'side-bar', uppercase: true, scale: 1.05, tracking: 0.03, color: 'ink' },
      entry: { order: 'role-first', italicSubtitle: false },
      bullet: '•',
      skills: 'labeled',
    },
  },
  elegant: {
    id: 'elegant',
    name: 'Elegant Serif',
    tagline: 'Refined serif with generous spacing',
    description: 'Merriweather serif, centred header and rules framing uppercase headings for a calm, literary feel.',
    bestFor: ['Consultants', 'Writers', 'Senior professionals'],
    atsNote: 'Single column, conventional headings.',
    defaults: { fontId: 'merriweather', fontSize: 10, accentColor: '#9d174d', sectionSpacing: 1.15, lineHeight: 1.42, marginMm: 18 },
    sectionOrder: ['summary', 'experience', 'education', 'skills', 'awards', 'certifications'],
    style: {
      header: {
        align: 'center',
        variant: 'plain',
        nameScale: 2.2,
        nameColor: 'accent',
        nameUppercase: false,
        nameTracking: 0.01,
        headlineColor: 'ink',
        separator: '  ·  ',
      },
      heading: { variant: 'centered-rules', uppercase: true, scale: 1.02, tracking: 0.06, color: 'ink' },
      entry: { order: 'role-first', italicSubtitle: true },
      bullet: '•',
      skills: 'inline',
    },
  },
  fresh: {
    id: 'fresh',
    name: 'Fresh Start',
    tagline: 'Skills and projects take the lead',
    description: 'Built for career changers: skills and project evidence sit near the top, under calm tracked headings.',
    bestFor: ['Career changers', 'Bootcamp graduates', 'Returners to work'],
    atsNote: 'Single column; skills are listed before experience by default order.',
    defaults: { fontId: 'source-sans', fontSize: 10.5, accentColor: '#15803d', sectionSpacing: 1.05, lineHeight: 1.4, marginMm: 16 },
    sectionOrder: ['summary', 'skills', 'projects', 'experience', 'education', 'volunteer'],
    style: {
      header: {
        align: 'left',
        variant: 'plain',
        nameScale: 2.2,
        nameColor: 'ink',
        nameUppercase: false,
        nameTracking: 0,
        headlineColor: 'accent',
        separator: '  •  ',
      },
      heading: { variant: 'tracked', uppercase: true, scale: 0.96, tracking: 0.07, color: 'ink' },
      entry: { order: 'role-first', italicSubtitle: false },
      bullet: '•',
      skills: 'labeled',
    },
  },
  campus: {
    id: 'campus',
    name: 'Campus & NYSC',
    tagline: 'Education first, evidence of service',
    description: 'Centred header with education and service roles up front — made for finalists, corps members and interns.',
    bestFor: ['NYSC members', 'Students', 'Internships'],
    atsNote: 'Single column; education is placed first by default order.',
    defaults: { fontId: 'noto-sans', fontSize: 10, accentColor: '#166534', sectionSpacing: 1.05, lineHeight: 1.38, marginMm: 16 },
    sectionOrder: ['summary', 'education', 'experience', 'skills', 'projects', 'volunteer', 'certifications'],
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
      heading: { variant: 'rule', uppercase: true, scale: 1.03, tracking: 0.04, color: 'ink' },
      entry: { order: 'role-first', italicSubtitle: true },
      bullet: '•',
      skills: 'labeled',
    },
  },
  warm: {
    id: 'warm',
    name: 'Warm & Friendly',
    tagline: 'Approachable for people-facing roles',
    description: 'Soft orange accents, tracked headings and roomy spacing that feel welcoming rather than corporate.',
    bestFor: ['Retail', 'Hospitality', 'Customer service'],
    atsNote: 'Single column, standard headings.',
    defaults: { fontId: 'source-sans', fontSize: 10.5, accentColor: '#c2410c', sectionSpacing: 1.12, lineHeight: 1.42, marginMm: 17 },
    sectionOrder: ['summary', 'experience', 'skills', 'education', 'certifications'],
    style: {
      header: {
        align: 'left',
        variant: 'plain',
        nameScale: 2.2,
        nameColor: 'ink',
        nameUppercase: false,
        nameTracking: 0,
        headlineColor: 'accent',
        separator: '  •  ',
      },
      heading: { variant: 'tracked', uppercase: true, scale: 1, tracking: 0.05, color: 'accent' },
      entry: { order: 'role-first', italicSubtitle: false },
      bullet: '•',
      skills: 'labeled',
    },
  },
  swiss: {
    id: 'swiss',
    name: 'Swiss Clean',
    tagline: 'Precise grid, red accent, lots of air',
    description: 'Wide-tracked uppercase headings, dash bullets and a single red accent for a sharp, systematic look.',
    bestFor: ['Product', 'Startups', 'Marketing'],
    atsNote: 'Single column, standard headings, clean reading order.',
    defaults: { fontId: 'inter', fontSize: 9.75, accentColor: '#dc2626', sectionSpacing: 0.95, lineHeight: 1.34, marginMm: 14 },
    sectionOrder: ['summary', 'skills', 'experience', 'projects', 'education', 'certifications'],
    style: {
      header: {
        align: 'left',
        variant: 'rule',
        nameScale: 2.3,
        nameColor: 'ink',
        nameUppercase: true,
        nameTracking: 0.02,
        headlineColor: 'accent',
        separator: '  |  ',
      },
      heading: { variant: 'tracked', uppercase: true, scale: 0.95, tracking: 0.08, color: 'ink' },
      entry: { order: 'role-first', italicSubtitle: false },
      bullet: '–',
      skills: 'inline',
    },
  },
};

export const TEMPLATE_LIST = Object.values(TEMPLATES);

/** Design settings for switching templates: keeps paper size and date format. */
export function designForTemplate(templateId: TemplateId, current: DesignSettings): DesignSettings {
  return { ...current, ...TEMPLATES[templateId].defaults, templateId };
}
