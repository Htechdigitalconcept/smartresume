/**
 * Picks the words worth spell-checking; proper nouns, acronyms and tool names are skipped.
 * Sentence-start capitals keep their capital: checking them lowercased made proper nouns
 * (Japanese, Tokyo) fail the dictionary forever, and their "fixes" replaced the word with
 * itself — saved unchanged, then back again on the next visit.
 */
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
          if (!KNOWN.has(lower) && !known.has(lower)) words.add(word);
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

/**
 * Runs Hunspell in a web worker so the page stays responsive. The worker (and
 * its compiled dictionary) is kept alive between checks: spawning a fresh
 * worker per check made every re-check cost a full dictionary load + compile.
 */
let spellWorkerInstance: Worker | null = null;
let nextRequestId = 1;
const pendingRequests = new Map<number, { resolve: (results: Misspelling[]) => void; reject: (error: Error) => void }>();

function spellWorker(): Worker {
  if (spellWorkerInstance) return spellWorkerInstance;
  const worker = new Worker(new URL('./spell.worker.ts', import.meta.url), { type: 'module' });
  worker.onmessage = (event: MessageEvent<{ id: number; results?: Misspelling[]; error?: string }>) => {
    const { id, results, error } = event.data;
    const pending = pendingRequests.get(id);
    if (!pending) return; // aborted or superseded
    pendingRequests.delete(id);
    if (results) pending.resolve(results);
    else pending.reject(new Error(error ?? 'Spell check failed'));
  };
  worker.onerror = () => {
    const failure = new Error('Spell check could not start in this browser.');
    for (const pending of pendingRequests.values()) pending.reject(failure);
    pendingRequests.clear();
    worker.terminate();
    spellWorkerInstance = null;
  };
  spellWorkerInstance = worker;
  return worker;
}

export function checkSpelling(words: string[], lang: 'en-GB' | 'en-US', signal?: AbortSignal): Promise<Misspelling[]> {
  return new Promise((resolve, reject) => {
    let worker: Worker;
    try {
      worker = spellWorker();
    } catch {
      reject(new Error('Spell check could not start in this browser.'));
      return;
    }
    const id = nextRequestId++;
    const onAbort = () => {
      pendingRequests.delete(id);
      reject(new DOMException('Spell check aborted', 'AbortError'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
    pendingRequests.set(id, {
      resolve: (results) => {
        signal?.removeEventListener('abort', onAbort);
        resolve(results);
      },
      reject: (error) => {
        signal?.removeEventListener('abort', onAbort);
        reject(error);
      },
    });
    worker.postMessage({ id, words, lang });
  });
}
