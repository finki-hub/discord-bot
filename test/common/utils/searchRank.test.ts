import { expect, test } from 'vitest';

import { closestEntry, type SearchEntry } from '@/common/utils/searchRank.js';

const entriesOf = (...names: string[]) =>
  names.map((name): SearchEntry => [name, name]);

test('prefers a whole word to the start of a longer one', () => {
  const staff = entriesOf('Елена Икономовска', 'Александар Икономов');

  expect(closestEntry(staff, 'Икономов')).toBe('Александар Икономов');
});

test('matches a word with a separator in it, in any order', () => {
  const courses = entriesOf(
    'Објектно-ориентирана анализа',
    'Објектно-ориентирано програмирање',
  );

  expect(closestEntry(courses, 'програмирање објектно-ориентирано')).toBe(
    'Објектно-ориентирано програмирање',
  );
});
