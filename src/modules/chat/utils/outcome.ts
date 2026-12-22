import { recordResult } from '@/common/services/interactionResult.js';

import { LLM_ERRORS, PRIVATE_STREAM_ERROR_CODES } from './constants.js';

const UNAVAILABLE_CODES: ReadonlySet<string> = new Set([
  'free_tier_unavailable',
  'LLM_DISABLED',
  'LLM_NOT_READY',
  'LLM_TIMEOUT',
  'LLM_UNAVAILABLE',
]);

const outcomeOf = (code: string) => {
  if (PRIVATE_STREAM_ERROR_CODES.has(code)) {
    return 'rejected';
  }

  return UNAVAILABLE_CODES.has(code) ? 'unavailable' : 'error';
};

// Only known codes are reported, since anything else can be an error message.
export const recordChatFailure = (interaction: object, code: string) => {
  recordResult(interaction, {
    errorType:
      Object.hasOwn(LLM_ERRORS, code) || PRIVATE_STREAM_ERROR_CODES.has(code)
        ? code
        : 'unknown',
    outcome: outcomeOf(code),
  });
};
