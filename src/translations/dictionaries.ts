import { Locale } from 'discord.js';

import { currentLanguage, type Language } from './language.js';
import { en } from './locales/en.js';
import { mk } from './locales/mk.js';
import { sq } from './locales/sq.js';
import { tr } from './locales/tr.js';

export type Translations = typeof mk;

export const dictionaries: Record<Language, Translations> = { en, mk, sq, tr };

export const translations = (): Translations => dictionaries[currentLanguage()];

// A section of the dictionary that reads in the current language each time it is
// used, so what holds it needs no language of its own. A text taken from it while
// the modules load stays Macedonian.
export const localized = <T extends object>(
  section: (dictionary: Translations) => T,
): T =>
  new Proxy(section(dictionaries.mk), {
    get: (_, key): unknown => Reflect.get(section(translations()), key),
  });

// What the data calls something, in the current language, or as it is when it
// has no translation.
export const translateTerm = (term: string): string => {
  const { terms } = translations();
  const key = term.trim().toLocaleLowerCase('mk');

  return Object.hasOwn(terms, key) ? (terms[key] ?? term) : term;
};

// The languages of the dictionary Discord's own client comes in.
const CLIENT_LANGUAGES = {
  [Locale.EnglishGB]: 'en',
  [Locale.EnglishUS]: 'en',
  [Locale.Turkish]: 'tr',
} as const satisfies Partial<Record<Locale, Language>>;

// A text of a command for Discord, which shows it in the language of each
// reader's client. The others get the command's own text, in Macedonian.
export const localizations = (text: (dictionary: Translations) => string) => ({
  [Locale.EnglishGB]: text(dictionaries.en),
  [Locale.EnglishUS]: text(dictionaries.en),
  [Locale.Turkish]: text(dictionaries.tr),
});

// The dictionary a reader's Discord client shows the commands in.
export const clientDictionary = (locale: string | undefined): Translations =>
  dictionaries[
    Object.entries(CLIENT_LANGUAGES).find(
      ([clientLocale]) => clientLocale === locale,
    )?.[1] ?? 'mk'
  ];

const LETTER = /\p{Letter}/u;
const STEP_TEXT_END = /[:…]/u;

// What the agent is doing, which the chat API always says in Macedonian. The text
// can have an emoji before it and more after it: "🔍 Пребарувам…" or "Ги
// проверувам предметите: Калкулус".
export const translateStep = (step: string): string => {
  const start = Math.max(step.search(LETTER), 0);
  const length = step.slice(start).search(STEP_TEXT_END);
  const end = length === -1 ? step.length : start + length;

  return `${step.slice(0, start)}${translateTerm(step.slice(start, end))}${step.slice(end)}`;
};
