import { expect, test } from 'vitest';

import { normalize } from '@/common/utils/words.js';

test.each([
  ['Запишување', 'zapishuvanje', 'zapisuvane'],
  ['чекор', 'čekor', 'cekor'],
  ['ќерка', 'kjerka', 'kerka'],
  ['џеб', 'dzheb', 'zeb'],
  ['вифи', 'WiFi', 'vifi'],
])('writes %s and %s the same', (cyrillic, latin, normalized) => {
  expect([normalize(cyrillic), normalize(latin)]).toStrictEqual([
    normalized,
    normalized,
  ]);
});
