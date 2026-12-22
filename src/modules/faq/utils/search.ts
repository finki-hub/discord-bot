import Fuse from 'fuse.js';

import { createTransliterationSearchMap } from '@/common/utils/transliteration.js';

import {
  getLink,
  getLinkNames,
  getNthLink,
  getNthQuestion,
  getQuestion,
  getQuestionNames,
} from './api.js';

const closestName = (names: string[], query: string) => {
  const transformedNames = createTransliterationSearchMap(names);

  const fuse = new Fuse(Object.keys(transformedNames), {
    includeScore: true,
    threshold: 0.4,
  });

  const closestLatinName = fuse.search(query)[0]?.item;

  return closestLatinName === undefined
    ? undefined
    : transformedNames[closestLatinName];
};

export const getClosestQuestion = async (question: number | string) => {
  // People count from 1, as /questions does, and the API from 0.
  if (typeof question === 'number') {
    return getNthQuestion(question - 1);
  }

  const questions = await getQuestionNames();

  return questions === null
    ? null
    : getQuestion(closestName(questions, question));
};

export const getClosestLink = async (link: number | string) => {
  // People count from 1, as /links does, and the API from 0.
  if (typeof link === 'number') {
    return getNthLink(link - 1);
  }

  const links = await getLinkNames();

  return links === null ? null : getLink(closestName(links, link));
};

// Why a question or link did not come back: `names` are the ones there are, or
// null when they could not be read either.
export const missingEntryOutcome = (
  names: null | string[],
  query: number | string,
) => {
  if (names === null) {
    return 'unavailable';
  }

  const exists =
    typeof query === 'number'
      ? query <= names.length
      : closestName(names, query) !== undefined;

  return exists ? 'unavailable' : 'not_found';
};
