import { mistypedEntry, nearestEntries } from '@/common/utils/entrySearch.js';
import {
  closestEntry,
  exactEntry,
  type SearchEntry,
} from '@/common/utils/searchRank.js';
import { transliterateEntries } from '@/common/utils/transliteration.js';
import { isMistypedWord, isSameWord } from '@/common/utils/words.js';
import {
  getCourseAbbreviations,
  getCourseEnglishNames,
  getCourseNameVariants,
} from '@/modules/course/utils/data.js';

import { getCourseSearch, setCourseSearch } from './cache.js';

// `abbreviations` are apart, since a few letters are close to many names: only
// a whole one means its course.
const courseSearch = () => {
  const cached = getCourseSearch();

  if (cached !== null) {
    return cached;
  }

  const search = {
    abbreviations: transliterateEntries(getCourseAbbreviations()),
    names: transliterateEntries([
      ...getCourseNameVariants(),
      ...getCourseEnglishNames(),
    ]),
  };
  setCourseSearch(search);

  return search;
};

export const getCourseOptions = (): SearchEntry[] => {
  const { abbreviations, names } = courseSearch();

  return [...names, ...abbreviations];
};

export const getClosestCourse = (course: string) => {
  const { abbreviations, names } = courseSearch();

  return (
    exactEntry(names, course) ??
    exactEntry(abbreviations, course) ??
    closestEntry(names, course) ??
    mistypedEntry(
      [...getCourseNameVariants(), ...getCourseEnglishNames()],
      course,
      (typed, written) =>
        isSameWord(typed, written) || isMistypedWord(typed, written),
    )
  );
};

export const getNearestCourses = (course: string) => {
  const names = new Set(getCourseNameVariants().map(([, name]) => name));

  return nearestEntries(
    [...names].map((name) => ({ content: '', name })),
    course,
  );
};
