/// <reference lib="webworker" />
import NSpell from 'nspell';
import gbAff from '../../../node_modules/dictionary-en-gb/index.aff?url';
import gbDic from '../../../node_modules/dictionary-en-gb/index.dic?url';
import usAff from '../../../node_modules/dictionary-en/index.aff?url';
import usDic from '../../../node_modules/dictionary-en/index.dic?url';

const FILES = { 'en-GB': [gbAff, gbDic], 'en-US': [usAff, usDic] } as const;
type Lang = keyof typeof FILES;

async function text(url: string) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Could not load the dictionary (${response.status})`);
  return response.text();
}

// Compiling Hunspell from a ~1.5MB dictionary takes seconds on a phone, so
// each language is loaded and compiled once, then reused for every check.
const spellers = new Map<Lang, Promise<ReturnType<typeof NSpell>>>();

function speller(lang: Lang) {
  let pending = spellers.get(lang);
  if (!pending) {
    pending = (async () => {
      const [aff, dic] = await Promise.all(FILES[lang].map(text));
      return NSpell(aff!, dic!);
    })();
    spellers.set(lang, pending);
    pending.catch(() => spellers.delete(lang));
  }
  return pending;
}

self.onmessage = async (event: MessageEvent<{ id: number; words: string[]; lang: Lang }>) => {
  const { id, words, lang } = event.data;
  try {
    const spell = await speller(lang);
    const results = words
      .filter((word) => !spell.correct(word))
      .slice(0, 40)
      .map((word) => ({ word, suggestions: spell.suggest(word).slice(0, 4) }));
    self.postMessage({ id, results });
  } catch (error) {
    self.postMessage({ id, error: error instanceof Error ? error.message : String(error) });
  }
};
