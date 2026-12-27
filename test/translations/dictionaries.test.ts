import { setTimeout as delay } from 'node:timers/promises';
import { expect, test } from 'vitest';

import {
  clientDictionary,
  dictionaries,
  localized,
  translateStep,
  translateTerm,
} from '@/translations/dictionaries.js';
import { labels } from '@/translations/labels.js';
import {
  currentLanguage,
  type Language,
  withLanguage,
} from '@/translations/language.js';

const CYRILLIC = /\p{Script=Cyrillic}/u;
const TRANSLATED = ['en', 'sq', 'tr'] as const satisfies Language[];

// Every text of a dictionary by its path, with the functions called.
const textsOf = (value: unknown, path = ''): Array<[string, string]> => {
  if (typeof value === 'function') {
    const call = value as (...args: unknown[]) => unknown;
    // The pagination texts take one label, or an object with it.
    const argument = path.endsWith('.noEntries')
      ? 'x'
      : { label: 'x', page: 1, pages: 2, total: 3 };

    return [[path, String(call(argument, 'x'))]];
  }

  return typeof value === 'object' && value !== null
    ? Object.entries(value).flatMap(([key, inner]) =>
        textsOf(inner, `${path}.${key}`),
      )
    : [[path, String(value)]];
};

test('is Macedonian outside a server', () => {
  expect(currentLanguage()).toBe('mk');
  expect(labels.close).toBe('Затвори');
});

const closeIn = (language: Language, wait: number) =>
  withLanguage(language, async () => {
    await delay(wait);

    return labels.close;
  });

test('keeps the language of each piece of work apart', async () => {
  await expect(
    Promise.all([closeIn('en', 10), closeIn('tr', 1), closeIn('sq', 5)]),
  ).resolves.toEqual(['Close', 'Kapat', 'Mbyll']);
});

test('lists the texts of the current language', () => {
  const words = localized((t) => t.prerequisiteWords);

  withLanguage('en', () => {
    expect(Object.values(words)).toEqual(['and', 'or']);
    expect({ ...words }).toEqual({ and: 'and', or: 'or' });
  });
});

test.each(TRANSLATED)('leaves nothing in Macedonian in %s', (language) => {
  const untranslated = textsOf({ ...dictionaries[language], terms: {} })
    .concat(
      Object.entries(dictionaries[language].terms).map(
        ([term, text]): [string, string] => [term, text],
      ),
    )
    .filter(([, text]) => text === '' || CYRILLIC.test(text));

  expect(untranslated).toEqual([]);
});

test('translates the same terms in every language', () => {
  const [en, sq, tr] = TRANSLATED.map((language) =>
    Object.keys(dictionaries[language].terms),
  );

  expect(sq).toEqual(en);
  expect(tr).toEqual(en);
  expect(en?.every((term) => term === term.toLocaleLowerCase('mk'))).toBe(true);
});

test('translates the terms of the data, and leaves the others', () => {
  expect(translateTerm('Лабораторија')).toBe('Лабораторија');

  withLanguage('en', () => {
    expect(translateTerm('Лабораторија')).toBe('Laboratory');
    expect(translateTerm('Нешто друго')).toBe('Нешто друго');
    expect(translateTerm('constructor')).toBe('constructor');
  });
});

test.each([
  ['🔍 Пребарувам…', '🔍 Searching…'],
  ['Ги проверувам предметите: Калкулус', 'Checking the courses: Калкулус'],
  ['Пронајдени извори: 4', 'Sources found: 4'],
  ['Нема пронајдени извори', 'No sources found'],
  ['Нов чекор', 'Нов чекор'],
  ['123', '123'],
  ['', ''],
])('says the step "%s" as "%s"', (step, translated) => {
  expect(translateStep(step)).toBe(step);
  expect(withLanguage('en', () => translateStep(step))).toBe(translated);
});

const nameFor = (locale?: string) =>
  clientDictionary(locale).contextCommandNames.prompt;

test('names the right-click menu as the client shows it', () => {
  expect(nameFor('en-GB')).toBe('Answer with FINKI Hub');
  expect(nameFor('tr')).toBe('FINKI Hub ile yanıtla');
  expect(nameFor('bg')).toBe('Одговори со ФИНКИ Хаб');
  expect(nameFor()).toBe('Одговори со ФИНКИ Хаб');
});
