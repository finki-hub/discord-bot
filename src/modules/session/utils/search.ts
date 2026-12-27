import {
  findEntries,
  nearestEntries,
  suggestEntries,
} from '@/common/utils/entrySearch.js';
import { isSameWord, normalize } from '@/common/utils/words.js';
import { getSessions } from '@/modules/session/utils/data.js';

import { startYear } from './order.js';

const WHITESPACE = /\s+/u;
const YEAR = /^\d{4}$/u;
const WINTER = 'Зимски';

// What people type, and the words the sessions are called by.
const WORDS = new Map(
  [
    ['1', 'прв'],
    ['1ви', 'прв'],
    ['2', 'втор'],
    ['2ри', 'втор'],
    ['i', 'прв'],
    ['ii', 'втор'],
    ['прва', 'прв'],
    ['први', 'прв'],
    ['јунска', 'јуни'],
    ['јунски', 'јуни'],
    ['летна', 'летен'],
    ['летни', 'летен'],
    ['летно', 'летен'],
    // The other languages of the bot, as the choices name the sessions.
    ['january', 'јануари'],
    ['janar', 'јануари'],
    ['ocak', 'јануари'],
    ['june', 'јуни'],
    ['qershor', 'јуни'],
    ['haziran', 'јуни'],
    ['september', 'септември'],
    ['shtator', 'септември'],
    ['eylül', 'септември'],
    ['winter', 'зимски'],
    ['dimëror', 'зимски'],
    ['güz', 'зимски'],
    ['summer', 'летен'],
    ['veror', 'летен'],
    ['bahar', 'летен'],
    ['first', 'прв'],
    ['parë', 'прв'],
    ['birinci', 'прв'],
    ['second', 'втор'],
    ['dytë', 'втор'],
    ['ikinci', 'втор'],
    ['midterm', 'колоквиум'],
    ['kolokuiumi', 'колоквиум'],
    // "Ara sınav", of which "sınav" is only the exam.
    ['ara', 'колоквиум'],
  ].map(([typed = '', used = '']) => [normalize(typed), used]),
);

const MIN_WORD_START = 3;

// What a typed word means, also while it is still being typed: "Wint".
const toSessionWord = (word: string) => {
  const typed = normalize(word);

  return (
    WORDS.get(typed) ??
    (typed.length < MIN_WORD_START
      ? undefined
      : WORDS.entries().find(([known]) => known.startsWith(typed))?.[1]) ??
    word
  );
};

// Every session is one, so they tell nothing apart.
const FILLERS = [
  'испит',
  'испитна',
  'распоред',
  'рок',
  'сесија',
  'exam',
  'session',
  'afati',
  'provim',
  'sınav',
  'sinav',
  'dönem',
].map((word) => normalize(word));

// The article of "kolokuiumi i dytë" and "afati i provimeve", which is not the "i" of "колоквиум I".
const ALBANIAN_ARTICLE = /(?<!\S)i\s+(?=dyt|par|provim)/giu;

const toWords = (text: string) =>
  text
    .replaceAll(ALBANIAN_ARTICLE, '')
    .split(WHITESPACE)
    .map((word) => toSessionWord(word))
    .filter((word) =>
      FILLERS.every((filler) => !isSameWord(filler, normalize(word))),
    );

const isHeldIn = (name: string, year: number) =>
  year === startYear(name) + (name.includes(WINTER) ? 0 : 1);

// The sessions, newest first, but the ones held in a year asked for before the
// others: 2025 is in both 2024/2025 and 2025/2026.
const toSearch = (text: string) => {
  const words = toWords(text);
  const year = Number(words.find((word) => YEAR.test(word)));
  const names = Object.keys(getSessions());

  return {
    entries: [
      ...names.filter((name) => isHeldIn(name, year)),
      ...names.filter((name) => !isHeldIn(name, year)),
    ].map((name) => ({ content: '', name })),
    text: words.join(' '),
  };
};

export const suggestSessions = (text: string) => {
  const search = toSearch(text);

  return suggestEntries(search.entries, search.text);
};

export const getClosestSession = (text: string): null | string => {
  const search = toSearch(text);

  return findEntries(search.entries, search.text)[0] ?? null;
};

export const getNearestSessions = (text: string) => {
  const search = toSearch(text);

  return nearestEntries(search.entries, search.text);
};
