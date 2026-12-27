import { expect, test, vi } from 'vitest';

import { getCourseComponent } from '@/modules/course/components/components.js';
import { CourseSchema } from '@/modules/course/schemas/Course.js';
import {
  translateCourseName,
  translateCourseText,
} from '@/modules/course/utils/names.js';
import { withLanguage } from '@/translations/language.js';

const course = (name: string, english: string, fields = {}) =>
  CourseSchema.parse({
    '2018-available': 'FALSE',
    '2023-available': 'TRUE',
    name,
    'name-en': english,
    ...fields,
  });

const COURSES = [
  course('Вештачка интелигенција за игри', 'AI for Games', {
    '2018-name': 'Роботика',
  }),
  course('Роботика', 'Robotics'),
  course('Напредни алгоритми', 'Advanced Algorithms (MSc)', {
    cycle: 'second',
  }),
  course('Напредни алгоритми', 'Advanced Algorithms'),
  course('Компјутерски мрежи', 'Computer Networks', { '2018-name': ' ' }),
  course('Компјутерски мрежи и безбедност', 'Computer Networks and Security', {
    '2018-name': 'Мрежна безбедност',
    '2023-code': 'F23L2W001',
    '2023-name': 'Компјутерски мрежи и безбедност',
    '2023-prerequisite': 'Компјутерски мрежи или 60 кредити',
  }),
];

vi.mock('@/modules/course/utils/data.js', () => ({
  getCourses: () => COURSES,
}));

test.each([
  ['Компјутерски мрежи', 'Computer Networks'],
  ['мрежна безбедност', 'Computer Networks and Security'],
  ['Напредни алгоритми', 'Advanced Algorithms'],
  // Another course had this name before.
  ['Роботика', 'Robotics'],
  ['Непознат предмет', 'Непознат предмет'],
])('calls %s %s', (name, english) => {
  expect(translateCourseName(name)).toBe(name);
  expect(withLanguage('sq', () => translateCourseName(name))).toBe(english);
});

test.each([
  [
    'Компјутерски мрежи или Компјутерски мрежи и безбедност',
    'Computer Networks or Computer Networks and Security',
  ],
  [
    'Напредни алгоритми и (Компјутерски мрежи или 60 кредити)',
    'Advanced Algorithms and (Computer Networks or 60 credits)',
  ],
  ['150 кредити', '150 credits'],
  ['Компјутерски мрежи ИЛИ 60 ЕКТС', 'Computer Networks or 60 credits'],
  // A course below has a blank name, which must not match everywhere.
  ['Компјутерски мрежи + 60 кредити', 'Компјутерски мрежи + 60 кредити'],
  // Half translated is worse than not at all.
  ['Компјутерски мрежи 2', 'Компјутерски мрежи 2'],
  ['Компјутерски мрежи или друг услов', 'Компјутерски мрежи или друг услов'],
])('writes %s as %s', (text, english) => {
  expect(translateCourseText(text)).toBe(text);
  expect(withLanguage('en', () => translateCourseText(text))).toBe(english);
});

const joinedNames = () =>
  translateCourseText('Компјутерски мрежи или 60 кредити');

test('joins the English names in the language of the server', () => {
  expect(withLanguage('sq', joinedNames)).toBe(
    'Computer Networks ose 60 kredite',
  );
  expect(withLanguage('tr', joinedNames)).toBe(
    'Computer Networks veya 60 kredi',
  );
});

test('puts the English name on the card, with the Macedonian one under it', () => {
  const networks = COURSES.at(-1);
  expect.assert(networks !== undefined);
  const textIn = (language: 'en' | 'mk') =>
    withLanguage(language, () =>
      JSON.stringify(getCourseComponent(networks).toJSON()),
    );

  expect(textIn('mk')).toContain(
    String.raw`## Компјутерски мрежи и безбедност\n-# Computer Networks and Security`,
  );
  expect(textIn('en')).toContain(
    String.raw`## Computer Networks and Security\n-# Компјутерски мрежи и безбедност`,
  );
  expect(textIn('en')).toContain(
    '**Prerequisite:** Computer Networks or 60 credits',
  );
  expect(textIn('en')).not.toContain('**Name:**');
});
