/**
 * Semantic neighbours for skills matching: related tools in the same family,
 * acronyms spelled out the other way round, and shared concepts in different
 * word orders. These earn partial credit only — the advert's exact term stays
 * "missing", and the Match page shows the evidence that earned the credit.
 */
import { stemmer } from 'stemmer';
import { containsTerm, stemText, tokenize } from './keywords';
import { lookupSkill, termPattern, variantsOf } from './lexicon';

export interface RelatedEvidence {
  /** The related thing the resume actually shows. */
  evidence: string;
  /** Share of the keyword's weight credited, 0–1. Never 1: that is a match. */
  credit: number;
  basis: 'related skill' | 'expanded acronym' | 'shared words';
}

/** Families of interchangeable-ish tools: showing one evidences the capability. */
const CLUSTERS: string[][] = [
  ['PostgreSQL', 'MySQL', 'Microsoft SQL Server', 'SQLite', 'Oracle Database'],
  ['AWS', 'Microsoft Azure', 'Google Cloud'],
  ['QuickBooks', 'Sage', 'Xero', 'Tally'],
  ['Salesforce', 'HubSpot', 'CRM'],
  ['Jira', 'Asana', 'Trello', 'Notion'],
  ['Microsoft Office', 'Google Workspace'],
  ['Figma', 'Adobe XD', 'Sketch'],
  ['Power BI', 'Tableau', 'Looker'],
  ['unit testing', 'Jest', 'Playwright', 'Cypress', 'Selenium', 'test automation'],
  ['Docker', 'Kubernetes'],
  ['React', 'Vue.js', 'Angular'],
  ['TypeScript', 'JavaScript'],
  ['Git', 'GitHub Actions'],
  ['Zendesk', 'Freshdesk'],
];

const ACRONYMS: Record<string, string> = {
  KPI: 'key performance indicator',
  SLA: 'service level agreement',
  OKR: 'objectives and key results',
  VAT: 'value added tax',
  PAYE: 'pay as you earn',
  UI: 'user interface',
  UX: 'user experience',
  SEO: 'search engine optimisation',
  HR: 'human resources',
  CRM: 'customer relationship management',
  ML: 'machine learning',
  AI: 'artificial intelligence',
};

const sameSkill = (a: string, b: string): boolean => {
  const la = lookupSkill(a)?.name.toLowerCase() ?? a.trim().toLowerCase();
  const lb = lookupSkill(b)?.name.toLowerCase() ?? b.trim().toLowerCase();
  return la === lb || termPattern(a).test(b.toLowerCase()) || termPattern(b).test(a.toLowerCase());
};

const STOP = new Set(['and', 'the', 'of', 'for', 'with', 'in', 'on', 'a', 'an', 'to', 'skills', 'skill']);

const phrasePresent = (phrase: string, lower: string, stems: string): boolean => {
  if (variantsOf(phrase).some((v) => termPattern(v).test(lower))) return true;
  const needle = tokenize(phrase).map((t) => stemmer(t)).join(' ');
  return needle.length > 0 && stems.includes(` ${needle} `);
};

export function findRelatedEvidence(term: string, resumeText: string, stems = stemText(resumeText)): RelatedEvidence | undefined {
  const lower = resumeText.toLowerCase();

  // Acronym one way, expansion the other.
  const asAcronym = /^[A-Z][A-Z0-9&]{1,5}$/.test(term.trim()) ? ACRONYMS[term.trim().toUpperCase()] : undefined;
  if (asAcronym && phrasePresent(asAcronym, lower, stems)) {
    return { evidence: asAcronym, credit: 0.7, basis: 'expanded acronym' };
  }
  const expansionHit = Object.entries(ACRONYMS).find(([, expansion]) => sameSkill(expansion, term));
  if (expansionHit && phrasePresent(expansionHit[0], lower, stems)) {
    return { evidence: expansionHit[0], credit: 0.7, basis: 'expanded acronym' };
  }

  // A sibling tool from the same family.
  for (const cluster of CLUSTERS) {
    if (!cluster.some((member) => sameSkill(member, term))) continue;
    const shown = cluster.find((member) => !sameSkill(member, term) && containsTerm(resumeText, member, stems));
    if (shown) {
      return { evidence: lookupSkill(shown)?.name ?? shown, credit: 0.5, basis: 'related skill' };
    }
  }

  // Most of the concept's words are present, just not as the exact phrase.
  const words = tokenize(term).filter((t) => !STOP.has(t) && t.length > 2);
  if (words.length >= 2) {
    const stemSet = new Set(stems.split(' ').filter(Boolean));
    const present = words.filter((w) => stemSet.has(stemmer(w)));
    const coverage = present.length / words.length;
    if (coverage >= 0.6 && coverage < 1) {
      return { evidence: present.join(' '), credit: Math.round(coverage * 0.6 * 10) / 10, basis: 'shared words' };
    }
    if (coverage >= 0.6 && present.length >= 2) {
      // All words present but in a different order/wording — still not the exact phrase.
      return { evidence: present.join(' '), credit: 0.5, basis: 'shared words' };
    }
  }

  return undefined;
}
