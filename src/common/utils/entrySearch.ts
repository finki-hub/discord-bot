import { type SearchEntry, searchRank, toQuery } from './searchRank.js';
import { PHRASES, SYNONYMS } from './synonyms.js';
import { isMistypedWord, isSameWord, normalize, toWords } from './words.js';

// What is searched: by its name first, and then by its content.
export type SearchableEntry = { content: string; name: string };

// How an entry matches, the best first. Below them are the ranks of a title
// that has the very words, and in between the ones with a similar title.
const SIMILAR_TITLE = 10;
const INSIDE_WORDS = 11;
const IN_CONTENT = 12;
const SOME_WORDS = 13;

// The rank `searchRank` gives to words found only inside of other words.
const CONTAINS = 5;

// Words that say nothing about what is asked.
const FILLERS = new Set(
  toWords(
    normalize(
      'а во да дали до е за и или има како каде кога кое кои кој колку ли ми може можам на не од по се си со сум треба што',
    ),
  ),
);

const synonyms = SYNONYMS.map(([typed, used]) => ({
  typed: normalize(typed),
  used: used.map((word) => normalize(word)),
}));

const phrases = PHRASES.map(([typed, used]) => ({
  typed: toWords(normalize(typed)).join(' '),
  used: normalize(used),
}));

type IndexedEntry = {
  content: string[];
  name: string;
  order: number;
  title: string;
  titleWords: string[];
};

const indexes = new WeakMap<readonly SearchableEntry[], IndexedEntry[]>();

const indexOf = (entries: readonly SearchableEntry[]) => {
  const existing = indexes.get(entries);

  if (existing !== undefined) {
    return existing;
  }

  const index = entries.map(({ content, name }, order) => {
    const title = normalize(name);

    return {
      content: [...new Set(toWords(normalize(content)))],
      name,
      order,
      title,
      titleWords: toWords(title),
    };
  });
  indexes.set(entries, index);

  return index;
};

// A word with synonyms is one that people mean, not a typo of another one.
type Meaning = { isKnown: boolean; written: string[] };

const withPhrases = (words: string[]) => {
  let text = ` ${words.join(' ')} `;

  for (const { typed, used } of phrases) {
    text = text.replace(` ${typed} `, () => ` ${used} `);
  }

  return toWords(text);
};

// Every word of the query, as the ways it can be written.
const toMeanings = (query: string): Meaning[] => {
  const words = withPhrases(toWords(query));
  const telling = words.filter((word) => !FILLERS.has(word));

  return (telling.length === 0 ? words : telling).map((word) => {
    const used = synonyms
      .filter(({ typed }) => isSameWord(typed, word))
      .flatMap((synonym) => synonym.used);

    return { isKnown: used.length > 0, written: [word, ...used] };
  });
};

const inTitle = (words: string[], { isKnown, written }: Meaning) =>
  words.some((word) =>
    written.some(
      (other) =>
        isSameWord(word, other) || (!isKnown && isMistypedWord(word, other)),
    ),
  );

const inContent = (words: string[], { written }: Meaning) =>
  words.some((word) => written.some((other) => isSameWord(word, other)));

type Match = { entry: IndexedEntry; rank: number; titleHits: number };

const matchEntries = (
  entries: readonly SearchableEntry[],
  text: string,
): Match[] => {
  const normalized = normalize(text);
  const query = toQuery(normalized);
  const meanings = toMeanings(normalized);

  return indexOf(entries)
    .flatMap((entry): Match[] => {
      const literal = searchRank(entry.title, query);
      const found = meanings.map((meaning) =>
        inTitle(entry.titleWords, meaning),
      );
      const titleHits = found.filter(Boolean).length;
      const match = (rank: number) => [{ entry, rank, titleHits }];

      if (literal !== null && literal !== CONTAINS) {
        return match(literal);
      }

      if (meanings.length > 0 && titleHits === meanings.length) {
        return match(SIMILAR_TITLE);
      }

      if (literal !== null) {
        return match(INSIDE_WORDS);
      }

      if (
        meanings.length > 0 &&
        meanings.every(
          (meaning, index) =>
            found[index] === true || inContent(entry.content, meaning),
        )
      ) {
        return match(IN_CONTENT);
      }

      return titleHits > 0 ? match(SOME_WORDS) : [];
    })
    .toSorted(
      (a, b) =>
        a.rank - b.rank ||
        b.titleHits - a.titleHits ||
        a.entry.order - b.entry.order,
    );
};

// The names of the entries a text can mean, the best first.
export const suggestEntries = (
  entries: readonly SearchableEntry[],
  text: string,
) =>
  matchEntries(entries, text)
    .filter(({ rank }) => rank !== SOME_WORDS)
    .map(({ entry }) => entry.name);

// The names of the entries whose title says they are what a text means, all as
// good as each other.
export const findEntries = (
  entries: readonly SearchableEntry[],
  text: string,
): string[] => {
  if (text.trim() === '') {
    return [];
  }

  const matches = matchEntries(entries, text);
  const best = matches[0]?.rank;

  return best === undefined || best > SIMILAR_TITLE
    ? []
    : matches
        .filter(({ rank }) => rank === best)
        .map(({ entry }) => entry.name);
};

const MAX_NEAREST = 5;

// The entry a text with typos means: the shortest one that has all its words.
export const mistypedEntry = (
  entries: readonly SearchEntry[],
  text: string,
  isWord: (typed: string, written: string) => boolean,
): null | string => {
  const words = toWords(normalize(text));

  if (words.length === 0) {
    return null;
  }

  const [closest] = entries
    .filter(([term]) => {
      const written = toWords(normalize(term));

      return words.every((word) =>
        written.some((other) => isWord(word, other)),
      );
    })
    .toSorted(([a], [b]) => a.length - b.length);

  return closest?.[1] ?? null;
};

// The names of the entries closest to a text that means none of them.
export const nearestEntries = (
  entries: readonly SearchableEntry[],
  text: string,
) =>
  matchEntries(entries, text)
    .filter(({ rank }) => rank !== INSIDE_WORDS)
    .slice(0, MAX_NEAREST)
    .map(({ entry }) => entry.name);

// The entries a text can mean, or the closest ones when it means none, so that
// the list is empty only when nothing is close.
export const suggestOrNearest = (
  entries: readonly SearchableEntry[],
  text: string,
) => {
  const suggested = suggestEntries(entries, text);

  return suggested.length > 0 ? suggested : nearestEntries(entries, text);
};
