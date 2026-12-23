import { mistypedEntry, nearestEntries } from '@/common/utils/entrySearch.js';
import { closestEntry, type SearchEntry } from '@/common/utils/searchRank.js';
import { transliterateEntries } from '@/common/utils/transliteration.js';
import { isMistypedName, normalize, toWords } from '@/common/utils/words.js';
import { getStaff } from '@/modules/staff/utils/data.js';

const WHITESPACE = /\s+/u;
const TITLES = new Set(
  toWords(
    normalize(
      'проф професор професорка доц доцент доцентка асс асистент асистентка вонр вонреден редовен др мр д-р м-р prof professor dr mr',
    ),
  ),
);

const isTitle = (word: string) =>
  toWords(normalize(word)).every((part) => TITLES.has(part));

// The name without the titles, unless there is nothing else.
export const withoutTitles = (text: string) => {
  const words = text.split(WHITESPACE).filter((word) => !isTitle(word));

  return words.length === 0 ? text : words.join(' ');
};

const getNames = () => getStaff().map(({ name }): SearchEntry => [name, name]);

// A name with another ending is often another person's, so only typos count.
export const getClosestStaff = (professor: string) => {
  const name = withoutTitles(professor);
  const names = getNames();

  return (
    closestEntry(transliterateEntries(names), name) ??
    mistypedEntry(
      names,
      name,
      (typed, written) => typed === written || isMistypedName(typed, written),
    )
  );
};

export const getNearestStaff = (professor: string) =>
  nearestEntries(
    getStaff().map(({ name }) => ({ content: '', name })),
    withoutTitles(professor),
  );
