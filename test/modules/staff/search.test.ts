import { expect, test, vi } from 'vitest';

import {
  getClosestStaff,
  getNearestStaff,
  withoutTitles,
} from '@/modules/staff/utils/search.js';

vi.mock('@/modules/staff/utils/data.js', () => ({
  getStaff: () =>
    [
      'Петре Ламески',
      'Миле Јованов',
      'Анастас Мишев',
      'Милош Јовановиќ',
      'Иван Китановски',
      'Димитар Трајанов',
      'Валентина Трајанова',
    ].map((name) => ({ name })),
}));

test.each([
  ['a surname', 'трајанов', 'Димитар Трајанов'],
  ['a name in Latin', 'petre', 'Петре Ламески'],
  ['a typo', 'ламевски', 'Петре Ламески'],
  ['a typo in Latin', 'petre lamesky', 'Петре Ламески'],
  ['a title', 'проф. д-р Ламески', 'Петре Ламески'],
  ['a whole title', 'професор трајанов', 'Димитар Трајанов'],
  ['the surname of somebody else', 'милев', null],
  ['another surname of somebody else', 'иванов', null],
  ['a surname with another ending', 'јовановски', null],
  ['only a title', 'асистент', null],
  ['a blank', '  ', null],
])('finds staff by %s', (_, text, name) => {
  expect(getClosestStaff(text)).toBe(name);
});

test('names the nearest staff to somebody who is not there', () => {
  expect(getNearestStaff('проф милев')).toContain('Миле Јованов');
});

test('keeps a text that is only a title', () => {
  expect(withoutTitles('проф')).toBe('проф');
});
