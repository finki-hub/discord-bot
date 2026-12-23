import { searchRank, toQuery } from '@/common/utils/searchRank.js';

import type { SearchableQuestion } from '../schemas/Question.js';

import { SYNONYMS } from './synonyms.js';
import { isMistypedWord, isSameWord, normalize, toWords } from './words.js';

// How a question matches, the best first. Below them are the ranks of a title
// that has the very words, and in between the ones with a similar title.
const SIMILAR_TITLE = 10;
const INSIDE_WORDS = 11;
const IN_ANSWER = 12;
const SOME_WORDS = 13;

// The rank `searchRank` gives to words found only inside of other words.
const CONTAINS = 5;

// Words that say nothing about what is asked.
const FILLERS = new Set(
  toWords(
    normalize(
      'а во да дали до е за и или има како каде кога кое кои кој ли ми може можам на не од по се си со сум треба што',
    ),
  ),
);

const synonyms = SYNONYMS.map(([typed, used]) => ({
  typed: normalize(typed),
  used: used.map((word) => normalize(word)),
}));

type IndexedQuestion = {
  answer: string[];
  name: string;
  order: number;
  title: string;
  titleWords: string[];
};

const indexes = new WeakMap<readonly SearchableQuestion[], IndexedQuestion[]>();

const indexOf = (questions: readonly SearchableQuestion[]) => {
  const existing = indexes.get(questions);

  if (existing !== undefined) {
    return existing;
  }

  const index = questions.map(({ content, name }, order) => {
    const title = normalize(name);

    return {
      answer: [...new Set(toWords(normalize(content)))],
      name,
      order,
      title,
      titleWords: toWords(title),
    };
  });
  indexes.set(questions, index);

  return index;
};

// Every word of the query, as the ways it can be written.
const toMeanings = (query: string) => {
  const words = toWords(query);
  const telling = words.filter((word) => !FILLERS.has(word));

  return (telling.length === 0 ? words : telling).map((word) => [
    word,
    ...synonyms
      .filter(({ typed }) => isSameWord(typed, word))
      .flatMap(({ used }) => used),
  ]);
};

const inTitle = (words: string[], meaning: string[]) =>
  words.some((word) =>
    meaning.some(
      (written) => isSameWord(word, written) || isMistypedWord(word, written),
    ),
  );

const inAnswer = (words: string[], meaning: string[]) =>
  words.some((word) => meaning.some((written) => isSameWord(word, written)));

type Match = { question: IndexedQuestion; rank: number; titleHits: number };

const matchQuestions = (
  questions: readonly SearchableQuestion[],
  text: string,
): Match[] => {
  const normalized = normalize(text);
  const query = toQuery(normalized);
  const meanings = toMeanings(normalized);

  return indexOf(questions)
    .flatMap((question): Match[] => {
      const literal = searchRank(question.title, query);
      const found = meanings.map((meaning) =>
        inTitle(question.titleWords, meaning),
      );
      const titleHits = found.filter(Boolean).length;
      const match = (rank: number) => [{ question, rank, titleHits }];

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
            found[index] === true || inAnswer(question.answer, meaning),
        )
      ) {
        return match(IN_ANSWER);
      }

      return titleHits > 0 ? match(SOME_WORDS) : [];
    })
    .toSorted(
      (a, b) =>
        a.rank - b.rank ||
        b.titleHits - a.titleHits ||
        a.question.order - b.question.order,
    );
};

// The names of the questions a text can mean, the best first.
export const suggestQuestions = (
  questions: readonly SearchableQuestion[],
  text: string,
) =>
  matchQuestions(questions, text)
    .filter(({ rank }) => rank !== SOME_WORDS)
    .map(({ question }) => question.name);

// The name of the question a text means, if some title says so: the shortest of
// the equally good ones.
export const findQuestion = (
  questions: readonly SearchableQuestion[],
  text: string,
): string | undefined => {
  if (text.trim() === '') {
    return undefined;
  }

  const matches = matchQuestions(questions, text);
  const best = matches[0]?.rank;

  return best === undefined || best > SIMILAR_TITLE
    ? undefined
    : matches
        .filter(({ rank }) => rank === best)
        .toSorted(
          (a, b) => a.question.title.length - b.question.title.length,
        )[0]?.question.name;
};

// The names of the questions closest to a text that means none of them.
export const nearestQuestions = (
  questions: readonly SearchableQuestion[],
  text: string,
  limit: number,
) =>
  matchQuestions(questions, text)
    .filter(({ rank }) => rank !== INSIDE_WORDS)
    .slice(0, limit)
    .map(({ question }) => question.name);
