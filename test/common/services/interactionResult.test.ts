import { expect, test } from 'vitest';

import {
  missingOutcome,
  recordResult,
  resultOf,
} from '@/common/services/interactionResult.js';

test('an interaction nothing was recorded about went well', () => {
  expect(resultOf({})).toStrictEqual({ outcome: 'ok' });
});

test('a result belongs to its own interaction, and the last one counts', () => {
  const interaction = {};
  recordResult(interaction, { item: 'Калкулус', outcome: 'ok' });
  recordResult(interaction, { outcome: 'unavailable' });

  expect(resultOf(interaction)).toStrictEqual({ outcome: 'unavailable' });
  expect(resultOf({})).toStrictEqual({ outcome: 'ok' });
});

test('nothing can be found in a list that did not load', () => {
  expect(missingOutcome([])).toBe('unavailable');
  expect(missingOutcome(['Калкулус'])).toBe('not_found');
});
