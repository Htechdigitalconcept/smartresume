/** Picks the words worth spell-checking; proper nouns, acronyms and tool names are skipped. */
import { LEXICON } from '@/lib/ats/lexicon';

const KNOWN = new Set(
  LEXICON.flatMap((e) => [e.name, ...e.aliases])
    .flatMap((term) => term.toLowerCase().split(/[\s/-]+/))
    .concat(['naira', 'kobo', 'nysc', 'siwes', 'fintech', 'onboarding', 'upskill', 'upskilling', 'cashless', 'agribusiness', 'telco', 'ecommerce']),
);

export function wordsToCheck(texts: string[], alsoKnown: string[] = []): string[] {
  const known = new Set(alsoKnown.flatMap((t) => t.toLowerCase().split(/[\s/-]+/)));
  const words = new Set<string>();
  for (const text of texts) {
    const clean = text.replace(/\S+@\S+|\bhttps?:\/\/\S+|\b[\w-]+(\.[\w-]+)+(\/\S*)?/g, ' ');
    for (const sentence of clean.split(/(?<=[.!?:])\s+/)) {
      const tokens = sentence.match(/[\p{L}\p{M}\p{N}'’-]+/gu) ?? [];
      tokens.forEach((token, i) => {
        for (const part of token.split('-')) {
          const word = part.replace(/’/g, "'").replace(/^'+|'+$/g, '');
          if (word.length < 3 || /\p{N}/u.test(word) || /[^\p{ASCII}]/u.test(word)) continue;
          const capitalised = /^\p{Lu}/u.test(word);
          if (/\p{Lu}/u.test(word.slice(1)) || (capitalised && i > 0)) continue;
          const lower = word.toLowerCase();
          if (!KNOWN.has(lower) && !known.has(lower)) words.add(capitalised ? lower : word);
        }
      });
    }
  }
  return [...words];
}

export interface Misspelling {
  word: string;
  suggestions: string[];
}

/** Runs Hunspell in a web worker so the page stays responsive. */
export function checkSpelling(words: string[], lang: 'en-GB' | 'en-US', signal?: AbortSignal): Promise<Misspelling[]> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./spell.worker.ts', import.meta.url), { type: 'module' });
    const stop = () => worker.terminate();
    signal?.addEventListener('abort', stop, { once: true });
    worker.onmessage = (event: MessageEvent<{ results?: Misspelling[]; error?: string }>) => {
      stop();
      if (event.data.results) resolve(event.data.results);
      else reject(new Error(event.data.error ?? 'Spell check failed'));
    };
    worker.onerror = () => {
      stop();
      reject(new Error('Spell check could not start in this browser.'));
    };
    worker.postMessage({ words, lang });
  });
}
