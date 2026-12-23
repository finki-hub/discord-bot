import {
  findEntries,
  type SearchableEntry,
} from '@/common/utils/entrySearch.js';

import {
  getLink,
  getNthLink,
  getNthQuestion,
  getQuestion,
  getSearchableLinks,
  getSearchableQuestions,
} from './api.js';

// The shortest of the equally good ones.
const findQuestion = (questions: SearchableEntry[], text: string) =>
  findEntries(questions, text).toSorted((a, b) => a.length - b.length)[0];

const findLink = (links: SearchableEntry[], text: string) =>
  findEntries(links, text)[0];

export const getClosestQuestion = async (question: number | string) => {
  // People count from 1, as /questions does, and the API from 0.
  if (typeof question === 'number') {
    return getNthQuestion(question - 1);
  }

  const questions = await getSearchableQuestions();

  return questions === null
    ? null
    : getQuestion(findQuestion(questions, question));
};

export const getClosestLink = async (link: number | string) => {
  // People count from 1, as /links does, and the API from 0.
  if (typeof link === 'number') {
    return getNthLink(link - 1);
  }

  const links = await getSearchableLinks();

  return links === null ? null : getLink(findLink(links, link));
};

// Why a question or link did not come back: `entries` are the ones there are, or
// null when they could not be read either.
export const missingEntryOutcome = (
  entries: null | SearchableEntry[],
  query: number | string,
) => {
  if (entries === null) {
    return 'unavailable';
  }

  const exists =
    typeof query === 'number'
      ? query <= entries.length
      : findEntries(entries, query).length > 0;

  return exists ? 'unavailable' : 'not_found';
};
