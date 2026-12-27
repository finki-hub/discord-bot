/* eslint-disable camelcase -- SSE error codes use snake_case */
import type { StreamEvent } from '@/common/types/StreamEvent.js';

import {
  commandErrorFunctions,
  commandErrors,
} from '@/translations/commands.js';

// A request that never answers must eventually release the interaction and stop
// consuming a stream reader.
export const CHAT_CONNECT_TIMEOUT_MS = 30_000;
export const CHAT_REQUEST_TIMEOUT_MS = 10_000;
export const CHAT_STREAM_IDLE_TIMEOUT_MS = 120_000;

// API stream error codes get their own wording: `interrupted` follows a partial
// answer that stays visible, so a generic "sending failed" would mislead.
const LLM_ERRORS: Readonly<Record<string, keyof typeof commandErrors>> = {
  agent_error: 'agentError',
  credential_required: 'credentialRequired',
  free_tier_unavailable: 'freeTierUnavailable',
  interrupted: 'answerInterrupted',
  LLM_DISABLED: 'llmDisabled',
  LLM_NOT_READY: 'llmNotReady',
  LLM_TIMEOUT: 'llmTimeout',
  LLM_UNAVAILABLE: 'llmUnavailable',
  no_answer: 'noAnswer',
  sponsored_request_in_progress: 'sponsoredRequestInProgress',
};

// Whether the code has a wording of its own.
export const isLlmError = (code: string): boolean =>
  Object.hasOwn(LLM_ERRORS, code);

export const llmErrorMessage = (code: string): string =>
  commandErrors[
    (isLlmError(code) ? LLM_ERRORS[code] : undefined) ?? 'unknownChatError'
  ];

// Expected transport failures: log them as warnings, not captured exceptions.
export const TRANSIENT_LLM_ERRORS: ReadonlySet<string> = new Set([
  'LLM_TIMEOUT',
  'LLM_UNAVAILABLE',
]);

// About the asker's own key or quota, so replies in a channel do not show them.
export const PRIVATE_STREAM_ERROR_CODES: ReadonlySet<string> = new Set([
  'credential_required',
  'free_quota_exhausted',
  'sponsored_request_in_progress',
]);

const assertNever = (value: never): never => {
  throw new Error(`Unexpected stream event: ${JSON.stringify(value)}`);
};

export const localizeStreamEvent = (event: StreamEvent): StreamEvent => {
  switch (event.type) {
    case 'done':
      return event;
    case 'error': {
      const message =
        event.code === 'free_quota_exhausted'
          ? commandErrorFunctions.freeQuotaExhausted(event.resets_at)
          : llmErrorMessage(event.code);

      return { ...event, message };
    }
    case 'reset':
    case 'status':
    case 'thinking':
    case 'token':
    case 'tool_call':
    case 'tool_result':
    case 'widget':
      return event;
    default:
      return assertNever(event);
  }
};
