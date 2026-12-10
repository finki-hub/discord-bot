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
export const LLM_ERRORS: Record<string, string> = {
  agent_error: commandErrors.agentError,
  credential_required: commandErrors.credentialRequired,
  free_tier_unavailable: commandErrors.freeTierUnavailable,
  interrupted: commandErrors.answerInterrupted,
  LLM_DISABLED: commandErrors.llmDisabled,
  LLM_NOT_READY: commandErrors.llmNotReady,
  LLM_TIMEOUT: commandErrors.llmTimeout,
  LLM_UNAVAILABLE: commandErrors.llmUnavailable,
  no_answer: commandErrors.noAnswer,
  sponsored_request_in_progress: commandErrors.sponsoredRequestInProgress,
} as const;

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
          : (LLM_ERRORS[event.code] ?? commandErrors.unknownChatError);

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
