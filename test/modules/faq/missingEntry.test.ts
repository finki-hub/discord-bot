import { expect, test } from 'vitest';

import { missingEntryOutcome } from '@/modules/faq/utils/search.js';

const names = ['Запишување семестар', 'Студентска служба'].map((name) => ({
  content: '',
  name,
}));

test.each([
  ['the names could not be read', null, 'служба', 'unavailable'],
  ['no name is close', names, 'xyzxyzxyz', 'not_found'],
  ['the number is past the end', names, 3, 'not_found'],
  ['a close name did not load', names, 'Студентска служба', 'unavailable'],
  ['an existing number did not load', names, 2, 'unavailable'],
] as const)('%s', (...[, available, query, outcome]) => {
  expect(missingEntryOutcome(available && [...available], query)).toBe(outcome);
});
