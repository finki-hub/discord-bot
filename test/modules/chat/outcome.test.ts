import { expect, test } from 'vitest';

import { resultOf } from '@/common/services/interactionResult.js';
import { recordChatFailure } from '@/modules/chat/utils/outcome.js';

test.each([
  ['free_quota_exhausted', 'free_quota_exhausted', 'rejected'],
  ['credential_required', 'credential_required', 'rejected'],
  ['LLM_TIMEOUT', 'LLM_TIMEOUT', 'unavailable'],
  ['agent_error', 'agent_error', 'error'],
  ['PRIVATE provider message', 'unknown', 'error'],
  ['toString', 'unknown', 'error'],
])('reports %s as %s', (code, errorType, outcome) => {
  const interaction = {};
  recordChatFailure(interaction, code);

  expect(resultOf(interaction)).toStrictEqual({ errorType, outcome });
});
