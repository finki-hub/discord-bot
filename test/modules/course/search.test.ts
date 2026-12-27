import { beforeEach, expect, test, vi } from 'vitest';

import { createAutocompleteOptions } from '@/common/commands/autocomplete.js';
import { clearCourseSearch } from '@/modules/course/utils/cache.js';
import {
  getClosestCourse,
  getCourseOptions,
  getNearestCourses,
} from '@/modules/course/utils/search.js';

const { getCourseNameVariants } = vi.hoisted(() => ({
  getCourseNameVariants: vi.fn<() => Array<[string, string]>>(),
}));

vi.mock('@/modules/course/utils/data.js', () => ({
  getCourseAbbreviations: () => [
    ['ООП', 'Објектно-ориентирано програмирање'],
    ['СП', 'Структурно програмирање'],
  ],
  getCourseEnglishNames: () => [
    ['Structured programming', 'Структурно програмирање'],
    ['Data Science', 'Наука за податоци'],
  ],
  getCourseNameVariants,
}));

beforeEach(() => {
  clearCourseSearch();
  getCourseNameVariants.mockReturnValue(
    [
      'Data Science',
      'Наука за податоци',
      'Објектно-ориентирано програмирање',
      'Оптимизација',
      'Спорт и здравје',
      'Структурно програмирање',
    ].map((name) => [name, name]),
  );
});

test.each([
  ['an abbreviation', 'СП', 'Структурно програмирање'],
  ['an abbreviation in Latin', 'oop', 'Објектно-ориентирано програмирање'],
  ['an English name', 'structured programming', 'Структурно програмирање'],
  ['a course named in English', 'Data Science', 'Data Science'],
  ['a name in Latin', 'strukturno', 'Структурно програмирање'],
  ['a typo', 'структрно програмирање', 'Структурно програмирање'],
  [
    'another form of a word',
    'структурното програмирање',
    'Структурно програмирање',
  ],
  ['a number it does not have', 'оптимизација 3', null],
  ['words out of order', 'здравје спорт', 'Спорт и здравје'],
  ['something else', 'xyzxyzxyz', null],
  ['a blank', '  ', null],
])('finds a course by %s', (_, text, course) => {
  expect(getClosestCourse(text)).toBe(course);
});

test('suggests the course of an abbreviation first', () => {
  expect(createAutocompleteOptions(getCourseOptions(), 'сп')).toEqual([
    { name: 'Структурно програмирање', value: 'Структурно програмирање' },
    { name: 'Спорт и здравје', value: 'Спорт и здравје' },
  ]);
});

test('names the nearest courses to one that is not there', () => {
  expect(getNearestCourses('оптимизација 3')).toStrictEqual(['Оптимизација']);
});

test('searches the new courses after a reload', () => {
  expect(getClosestCourse('Роботика')).toBeNull();

  getCourseNameVariants.mockReturnValue([['Роботика', 'Роботика']]);
  clearCourseSearch();

  expect(getClosestCourse('Роботика')).toBe('Роботика');
});

test('names the closest courses to an English name once', () => {
  expect(getNearestCourses('Structured programming 2')).toStrictEqual([
    'Структурно програмирање',
  ]);
});
