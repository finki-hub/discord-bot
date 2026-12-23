import Fuse from 'fuse.js';

// What is searched, and the entry it stands for.
export type SearchEntry = [term: string, value: string];

// How well a term matches a query, the best first.
const EXACT = 0;
const STARTS_WITH_QUERY = 1;
const STARTS_WITH_FIRST_WORD = 2;
const WHOLE_WORDS = 3;
const WORD_STARTS = 4;
const CONTAINS = 5;

const WHITESPACE = /\s+/u;
const WORD_SEPARATOR = /[\s(),./–-]+/u;

export const toQuery = (text: string) => {
  const phrase = text.trim().toLowerCase();

  return { phrase, words: phrase.split(WHITESPACE) };
};

type Query = ReturnType<typeof toQuery>;

// Null when some word of the query is not in the term. The words can be in any
// order.
export const searchRank = (term: string, { phrase, words }: Query) => {
  const text = term.toLowerCase();

  if (words.some((word) => !text.includes(word))) {
    return null;
  }

  if (text === phrase) {
    return EXACT;
  }

  if (text.startsWith(phrase)) {
    return STARTS_WITH_QUERY;
  }

  // Both ways, since a word of the query can have a separator in it.
  const termWords = [...text.split(WHITESPACE), ...text.split(WORD_SEPARATOR)];

  if (
    words.some((word) =>
      termWords.every((termWord) => !termWord.startsWith(word)),
    )
  ) {
    return CONTAINS;
  }

  if (text.startsWith(words[0] ?? '')) {
    return STARTS_WITH_FIRST_WORD;
  }

  return words.every((word) => termWords.includes(word))
    ? WHOLE_WORDS
    : WORD_STARTS;
};

export const exactEntry = (entries: readonly SearchEntry[], text: string) => {
  const { phrase } = toQuery(text);

  return entries.find(([term]) => term.toLowerCase() === phrase)?.[1] ?? null;
};

// The entry a text most likely means: the best one that has all its words, the
// shortest first, else the closest one despite typos.
export const closestEntry = (
  entries: readonly SearchEntry[],
  text: string,
): null | string => {
  const query = toQuery(text);

  if (query.phrase === '') {
    return null;
  }

  let best: null | { length: number; rank: number; value: string } = null;

  for (const [term, value] of entries) {
    const rank = searchRank(term, query);

    if (
      rank !== null &&
      rank !== CONTAINS &&
      (best === null ||
        rank < best.rank ||
        (rank === best.rank && term.length < best.length))
    ) {
      best = { length: term.length, rank, value };
    }
  }

  if (best !== null) {
    return best.value;
  }

  const fuse = new Fuse(entries, { keys: ['0'], threshold: 0.4 });

  return fuse.search(text)[0]?.item[1] ?? null;
};
