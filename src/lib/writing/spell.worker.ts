/// <reference lib="webworker" />
import NSpell from 'nspell';
import gbAff from '../../../node_modules/dictionary-en-gb/index.aff?url';
import gbDic from '../../../node_modules/dictionary-en-gb/index.dic?url';
import usAff from '../../../node_modules/dictionary-en/index.aff?url';
import usDic from '../../../node_modules/dictionary-en/index.dic?url';

const FILES = { 'en-GB': [gbAff, gbDic], 'en-US': [usAff, usDic] } as const;

async function text(url: string) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Could not load the dictionary (${response.status})`);
  return response.text();
}

self.onmessage = async (event: MessageEvent<{ words: string[]; lang: keyof typeof FILES }>) => {
  try {
    const { words, lang } = event.data;
    const [aff, dic] = await Promise.all(FILES[lang].map(text));
    const spell = NSpell(aff!, dic!);
    const results = words
      .filter((word) => !spell.correct(word))
      .slice(0, 40)
      .map((word) => ({ word, suggestions: spell.suggest(word).slice(0, 4) }));
    self.postMessage({ results });
  } catch (error) {
    self.postMessage({ error: error instanceof Error ? error.message : String(error) });
  }
};
