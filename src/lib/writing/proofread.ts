/** Rule-based grammar, spelling and style checks that need no dictionary or AI. */

export interface Correction {
  original: string;
  text: string;
  reasons: string[];
}

export const COMMON_MISSPELLINGS: Record<string, string> = {
  acheive: 'achieve',
  acheived: 'achieved',
  accomodate: 'accommodate',
  adress: 'address',
  agressive: 'aggressive',
  begining: 'beginning',
  beleive: 'believe',
  calender: 'calendar',
  collegue: 'colleague',
  comunication: 'communication',
  commitee: 'committee',
  definately: 'definitely',
  developement: 'development',
  enviroment: 'environment',
  experiance: 'experience',
  goverment: 'government',
  independant: 'independent',
  liase: 'liaise',
  liasion: 'liaison',
  maintainance: 'maintenance',
  managment: 'management',
  neccessary: 'necessary',
  occured: 'occurred',
  oppurtunity: 'opportunity',
  persue: 'pursue',
  posess: 'possess',
  profesional: 'professional',
  recieve: 'receive',
  recieved: 'received',
  recomend: 'recommend',
  refered: 'referred',
  responsibilty: 'responsibility',
  responsiblity: 'responsibility',
  seperate: 'separate',
  succesful: 'successful',
  successfull: 'successful',
  supervison: 'supervision',
  teh: 'the',
  thier: 'their',
  untill: 'until',
  wich: 'which',
};

const AN_EXCEPTIONS = /^(uni|use|usu|uti|ura|eu|one|once)/i;
const A_EXCEPTIONS = /^(hour|honest|honou?r|heir)/i;

export function proofread(input: string): Correction {
  let text = input;
  const reasons: string[] = [];
  const fix = (next: string, reason: string) => {
    if (next !== text) {
      text = next;
      reasons.push(reason);
    }
  };

  fix(
    text.replace(/\b[a-z]+\b/gi, (word) => {
      const better = COMMON_MISSPELLINGS[word.toLowerCase()];
      if (!better) return word;
      return word[0] === word[0]!.toUpperCase() ? better[0]!.toUpperCase() + better.slice(1) : better;
    }),
    'Fixed spelling',
  );
  fix(text.replace(/\b(\p{L}+)(\s+)\1\b/giu, (m, word: string) => (/^(had|that)$/i.test(word) ? m : word)), 'Removed a repeated word');
  fix(text.replace(/\b(a|an) (\p{L}+)/giu, (m, article: string, word: string) => {
    if (/^[A-Z]{2,}/.test(word)) return m; // acronyms depend on pronunciation
    const vowel = /^[aeiou]/i.test(word) && !AN_EXCEPTIONS.test(word);
    const wantsAn = vowel || A_EXCEPTIONS.test(word);
    const fixed = wantsAn ? 'an' : 'a';
    if (article.toLowerCase() === fixed) return m;
    return `${article[0] === 'A' ? fixed.replace('a', 'A') : fixed} ${word}`;
  }), 'Corrected "a"/"an"');
  fix(text.replace(/(^|\s)i(?=\s|'|’|$)/g, '$1I'), 'Capitalised "I"');
  fix(text.replace(/ {2,}/g, ' '), 'Removed extra spaces');
  fix(text.replace(/ +([,;:.!?])(?=\s|$)/g, '$1'), 'Removed a space before punctuation');
  fix(text.replace(/([,;])(?=\p{L})/gu, '$1 '), 'Added a space after punctuation');
  fix(text.replace(/([a-z]{2})\.(?=[A-Z][a-z])/g, '$1. '), 'Added a space after a full stop');
  fix(text.replace(/([.!?]{1})\1+(?=\s|$)/g, '$1'), 'Removed repeated punctuation');
  fix(text.replace(/(^|[.!?]\s+)(\p{Ll})(?=\p{Ll}*\s)/gu, (m, lead: string, c: string) => (/^(iOS|eBay|iPhone)/.test(text.slice(text.indexOf(m) + lead.length)) ? m : lead + c.toUpperCase())), 'Capitalised the start of a sentence');

  return { original: input, text, reasons };
}
