import { translations } from '@/translations/dictionaries.js';
import { formats } from '@/translations/labels.js';
import { currentLanguage } from '@/translations/language.js';

import { ACCREDITATION_YEARS } from '../constants.js';
import { type Course } from '../schemas/Course.js';
import { getCourses } from './data.js';

// In every language but Macedonian the courses go by their official English
// names, as on the other FINKI Hub sites.

const nameKey = (name: string) => name.trim().toLocaleLowerCase('mk');

const englishName = (course: Course) => {
  const name = course['name-en'];

  return typeof name === 'string' && name.trim() !== '' ? name : undefined;
};

const isUndergraduate = ({ cycle }: Course) =>
  cycle !== 'second' && cycle !== 'third';

type EnglishNames = {
  readonly byName: ReadonlyMap<string, string>;
  // The Macedonian names, longest first.
  readonly names: readonly string[];
};

// Every Macedonian name of the courses with its English one. A name means the
// course that has it now before one that had it in an accreditation, and the
// undergraduate course before the others.
const indexNames = (courses: readonly Course[]): EnglishNames => {
  const byName = new Map<string, string>();
  const ordered = [
    ...courses.filter((course) => isUndergraduate(course)),
    ...courses.filter((course) => !isUndergraduate(course)),
  ];
  const add = (name: string | undefined, english: string | undefined) => {
    const key = nameKey(name ?? '');

    if (english !== undefined && key !== '' && !byName.has(key)) {
      byName.set(key, english);
    }
  };

  for (const course of ordered) {
    add(course.name, englishName(course));
  }

  for (const course of ordered) {
    for (const year of ACCREDITATION_YEARS) {
      add(course[`${year}-name`], englishName(course));
    }
  }

  return {
    byName,
    names: byName
      .keys()
      .toArray()
      .toSorted((left, right) => right.length - left.length),
  };
};

const indexes = new WeakMap<readonly Course[], EnglishNames>();

const englishNames = (): EnglishNames => {
  const courses = getCourses();
  return indexes.getOrInsertComputed(courses, indexNames);
};

export const courseDisplayName = (course: Course): string =>
  currentLanguage() === 'mk'
    ? course.name
    : (englishName(course) ?? course.name);

// A course's name by one of its Macedonian ones.
export const translateCourseName = (name: string): string =>
  currentLanguage() === 'mk'
    ? name
    : (englishNames().byName.get(nameKey(name)) ?? name);

const SEPARATOR = /^[\s(),./;–-]+/u;
const CREDITS = /^(?<credits>\d+)\s*(?:кредити|ектс)(?!\p{Letter})/u;
const CONNECTOR = /^(?<word>или|и)(?![\p{Letter}\p{Number}])/u;
const CONTINUES_WORD = /^[\p{Letter}\p{Number}]/u;

// What the text starts with, as written and translated, or null when it is
// nothing known.
const nextPart = (
  text: string,
  { byName, names }: EnglishNames,
): null | { length: number; translated: string } => {
  const separator = SEPARATOR.exec(text)?.[0];

  if (separator !== undefined) {
    return { length: separator.length, translated: separator };
  }

  const key = text.toLocaleLowerCase('mk');
  const name = names.find(
    (known) =>
      key.startsWith(known) && !CONTINUES_WORD.test(key.slice(known.length)),
  );

  if (name !== undefined) {
    return { length: name.length, translated: byName.get(name) ?? name };
  }

  const credits = CREDITS.exec(key);

  if (credits !== null) {
    return {
      length: credits[0].length,
      translated: formats.prerequisiteCredits(
        credits.groups?.['credits'] ?? '',
      ),
    };
  }

  const word = CONNECTOR.exec(key)?.groups?.['word'];
  const { prerequisiteWords } = translations();

  return word === undefined
    ? null
    : {
        length: word.length,
        translated: word === 'и' ? prerequisiteWords.and : prerequisiteWords.or,
      };
};

// A text of course names, as a prerequisite: "Калкулус 1 или Математика 1" or
// "150 кредити". One that says anything else too stays as it is written, since
// half a translation is harder to read than none.
export const translateCourseText = (text: string): string => {
  if (currentLanguage() === 'mk') {
    return text;
  }

  const index = englishNames();
  let translated = '';
  let rest = text;

  while (rest.length > 0) {
    const part = nextPart(rest, index);

    if (part === null) {
      return text;
    }

    translated += part.translated;
    rest = rest.slice(part.length);
  }

  return translated;
};
