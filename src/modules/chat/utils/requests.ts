/* eslint-disable camelcase -- SSE payload fields mirror the backend wire contract. */

import { createParser } from 'eventsource-parser';
import { setTimeout as delay } from 'node:timers/promises';
import { z } from 'zod';

import type { StreamEvent } from '@/common/types/StreamEvent.js';

import { logger } from '@/common/logger/index.js';
import { analyticsDistinctId } from '@/common/services/analytics.js';
import { capMap, setNewest } from '@/common/utils/maps.js';
import { errorCategory } from '@/common/utils/safeError.js';
import { withTimeout } from '@/common/utils/timeout.js';
import { getApiKey, getChatbotUrl } from '@/configuration/environment.js';

import type { FeedbackOptions, SendPromptOptions } from '../schemas/Chat.js';

import {
  ChatApiError,
  type ChatHistoryDeleted,
  ChatHistoryDeletedSchema,
  SafeErrorDetailSchema,
} from '../schemas/Credentials.js';
import {
  isFreeModelSelectable,
  ModelCatalogResponseSchema,
} from '../schemas/Model.js';
import {
  CHAT_CONNECT_TIMEOUT_MS,
  CHAT_REQUEST_TIMEOUT_MS,
  CHAT_STREAM_IDLE_TIMEOUT_MS,
} from './constants.js';
import { fetchWhenUp } from './fetchWhenUp.js';
import { sanitizeOptions } from './utils.js';

// Await each event so the consumer finishes sending/editing its reply before the
// stream ends; firing them off unawaited lets the final flush race the in-flight
// reply and post a duplicate message.
const drainEvents = async (
  pending: StreamEvent[],
  onEvent: (event: StreamEvent) => Promise<void>,
) => {
  while (pending.length > 0) {
    const event = pending.shift();
    if (event !== undefined) {
      await onEvent(event);
    }
  }
};

const asString = (value: unknown, fallback = ''): string =>
  typeof value === 'string' ? value : fallback;

const parsePayload = (data: string): Record<string, unknown> => {
  try {
    const parsed = JSON.parse(data) as unknown;
    return typeof parsed === 'object' && parsed !== null
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
};

const toErrorEvent = (
  payload: Record<string, unknown>,
): Extract<StreamEvent, { type: 'error' }> => {
  const event: Extract<StreamEvent, { type: 'error' }> = {
    code: asString(payload['code'], 'error'),
    message: asString(payload['message']),
    type: 'error',
  };
  const resetsAt = asString(payload['resets_at']);
  if (resetsAt) {
    event.resets_at = resetsAt;
  }
  return event;
};

const toStatusEvent = (
  payload: Record<string, unknown>,
): Extract<StreamEvent, { type: 'status' }> => {
  const event: Extract<StreamEvent, { type: 'status' }> = {
    label: asString(payload['label']),
    type: 'status',
  };
  const state = asString(payload['state']);
  if (state) {
    event.state = state;
  }
  const tool = asString(payload['tool']);
  if (tool) {
    event.tool = tool;
  }
  return event;
};

const toStreamEvent = (sse: {
  data: string;
  event?: string | undefined;
}): null | StreamEvent => {
  const name = sse.event ?? '';
  if (name === '' || name === 'message') {
    // A bare `data:` frame (GPU passthrough) is answer text; the upstream escapes
    // newlines as a literal "\n".
    return { text: sse.data.replaceAll(String.raw`\n`, '\n'), type: 'token' };
  }

  const payload = parsePayload(sse.data);

  switch (name) {
    case 'done':
      return { type: 'done' };
    case 'error':
      return toErrorEvent(payload);
    case 'reset':
      return { type: 'reset' };
    case 'status':
      return toStatusEvent(payload);
    case 'thinking':
      return { text: asString(payload['text']), type: 'thinking' };
    case 'token':
      return { text: asString(payload['text']), type: 'token' };
    case 'tool_call': {
      const id = asString(payload['id']);
      const toolName = asString(payload['name']);
      if (id === '' || toolName === '') {
        return null;
      }
      return {
        id,
        label: asString(payload['label']) || toolName,
        name: toolName,
        type: 'tool_call',
      };
    }
    case 'tool_result': {
      const id = asString(payload['id']);
      const { ok } = payload;
      if (id === '' || typeof ok !== 'boolean') {
        return null;
      }
      return {
        id,
        name: asString(payload['name']),
        ok,
        summary: asString(payload['summary']),
        type: 'tool_result',
      };
    }
    case 'widget':
      return payload['widget'] === undefined
        ? null
        : { type: 'widget', widget: payload['widget'] };
    default:
      return null;
  }
};

export type StreamAccumulator = {
  answer: string;
  errored: boolean;
  // Text written after a tool call starts a new paragraph in the saved answer.
  segmentBreak?: boolean;
  // Structured tool results the cards under the answer are drawn from.
  widgets?: unknown[];
};

export const applyStreamEvent = (
  state: StreamAccumulator,
  event: StreamEvent,
): void => {
  switch (event.type) {
    case 'done':
      break;
    case 'error':
      // An `interrupted` error is emitted only after tokens have already
      // streamed, so the partial answer is valid and worth keeping (history,
      // feedback). Other codes (no_answer, agent_error) arrive after a
      // `reset`, leaving no answer to save.
      if (event.code !== 'interrupted') {
        state.errored = true;
      }
      break;
    case 'reset':
      state.answer = '';
      state.segmentBreak = false;
      break;
    case 'status':
      break;
    case 'thinking':
      // Reasoning is display-only: it must not enter the saved answer.
      break;
    case 'token':
      if (state.segmentBreak === true) {
        const text = event.text.trimStart();
        if (text === '') {
          break;
        }
        state.answer = `${state.answer.trimEnd()}\n\n${text}`;
        state.segmentBreak = false;
        break;
      }
      state.answer += event.text;
      break;
    case 'tool_call':
      state.segmentBreak = state.answer !== '';
      break;
    case 'tool_result':
      break;
    case 'widget':
      state.widgets = [...(state.widgets ?? []), event.widget];
      break;
  }
};

export const hasSavableAnswer = (state: StreamAccumulator): boolean =>
  state.answer.length > 0 && !state.errored;

const authHeaders = (): Record<string, string> => {
  const apiKey = getApiKey();
  if (apiKey === null) {
    throw new ChatApiError(401, 'API key not configured');
  }
  return {
    'Content-Type': 'application/json',
    'x-api-key': apiKey,
  };
};

type FetchOptions = NonNullable<Parameters<typeof fetch>[1]>;

const fetchWithTimeout = (
  input: string | URL,
  init: FetchOptions = {},
): Promise<Response> =>
  fetchWhenUp(input, {
    ...init,
    signal: AbortSignal.timeout(CHAT_REQUEST_TIMEOUT_MS),
  });

// Streaming responses can legitimately stay open for minutes, so only the
// initial connection is bounded here; each read is bounded separately.
const fetchStreamResponse = async (
  input: string | URL,
  init: FetchOptions,
): Promise<Response> => {
  const controller = new AbortController();
  const connectTimer = setTimeout(() => {
    controller.abort();
  }, CHAT_CONNECT_TIMEOUT_MS);

  try {
    return await fetchWhenUp(input, { ...init, signal: controller.signal });
  } catch (error) {
    if (controller.signal.aborted) {
      throw new Error('LLM_TIMEOUT', { cause: error });
    }
    throw error;
  } finally {
    clearTimeout(connectTimer);
  }
};

const readStreamChunk = (reader: ReadableStreamDefaultReader<Uint8Array>) =>
  withTimeout(reader.read(), CHAT_STREAM_IDLE_TIMEOUT_MS, 'LLM_TIMEOUT');

const parseSafeDetail = async (response: Response): Promise<string> => {
  try {
    const json = await response.json();
    return (
      SafeErrorDetailSchema.parse(json).detail ?? `HTTP ${response.status}`
    );
  } catch {
    return `HTTP ${response.status}`;
  }
};

export const deleteChatHistory = async (
  userId: string,
): Promise<ChatHistoryDeleted> => {
  const chatbotUrl = getChatbotUrl();

  if (chatbotUrl === null) {
    throw new ChatApiError(503, 'Chatbot URL not configured');
  }

  try {
    const result = await fetchWithTimeout(
      `${chatbotUrl}/chat/state/users/${userId}/history`,
      {
        headers: authHeaders(),
        method: 'DELETE',
      },
    );

    if (!result.ok) {
      const detail = await parseSafeDetail(result);
      throw new ChatApiError(result.status, detail);
    }

    return ChatHistoryDeletedSchema.parse(await result.json());
  } catch (error) {
    if (error instanceof ChatApiError) throw error;
    throw new ChatApiError(503, 'Chat history deletion failed');
  }
};

type ModelCatalog = z.infer<typeof ModelCatalogResponseSchema>;

const modelCatalogCache = new Map<
  string,
  { expiresAt: number; value: ModelCatalog }
>();
const modelCatalogFailures = new Map<string, number>();
const modelCatalogRequests = new Map<string, Promise<ModelCatalog | null>>();
const MODEL_CATALOG_CACHE_MS = 5 * 60 * 1_000;
const MODEL_CATALOG_CACHE_LIMIT = 1_000;
const MODEL_CATALOG_FAILURE_RETRY_MS = 10_000;

export const invalidateModelCatalog = (userId: string): void => {
  modelCatalogCache.delete(userId);
  modelCatalogFailures.delete(userId);
  modelCatalogRequests.delete(userId);
};

// The conversation the prompt continues and the Discord user who asked it.
type PromptSession = {
  conversationId: string;
  discordUserId: string;
};

export const sendPrompt = async (
  options: SendPromptOptions,
  { conversationId, discordUserId }: PromptSession,
  onEvent: (event: StreamEvent) => Promise<void>,
) => {
  const chatbotUrl = getChatbotUrl();

  if (chatbotUrl === null) {
    throw new Error('LLM_DISABLED');
  }

  const apiKey = getApiKey();

  if (apiKey === null) {
    throw new Error('LLM_UNAVAILABLE');
  }

  // The chat API's LLM analytics count the same user as the bot's analytics.
  const distinctId = analyticsDistinctId(discordUserId);

  const result = await fetchStreamResponse(`${chatbotUrl}/chat/`, {
    body: JSON.stringify(sanitizeOptions(options)),
    headers: {
      Accept: 'text/event-stream',
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'X-Conversation-Id': conversationId,
      ...(distinctId !== null && { 'X-Distinct-Id': distinctId }),
    },
    method: 'POST',
  });

  if (result.status === 503) {
    const text = await withTimeout(
      result.text(),
      CHAT_REQUEST_TIMEOUT_MS,
      'LLM_TIMEOUT',
    );

    if (text.includes('not ready')) {
      throw new Error('LLM_NOT_READY');
    }

    throw new Error('LLM_UNAVAILABLE');
  }

  if (!result.ok || !result.body || result.status !== 200) {
    throw new Error('LLM_UNAVAILABLE');
  }

  const responseId = result.headers.get('x-response-id');

  try {
    let receivedEvents = 0;
    const pendingEvents: StreamEvent[] = [];

    const parser = createParser({
      onEvent: (sse) => {
        receivedEvents++;
        const event = toStreamEvent(sse);
        if (event !== null) {
          pendingEvents.push(event);
        }
      },
    });

    const reader: ReadableStreamDefaultReader<Uint8Array> =
      result.body.getReader();

    try {
      const decoder = new TextDecoder();
      while (true) {
        const { done, value } = await readStreamChunk(reader);
        if (done) {
          break;
        }
        parser.feed(decoder.decode(value, { stream: true }));
        await drainEvents(pendingEvents, onEvent);
      }
    } finally {
      try {
        await reader.cancel();
      } catch {
        // The stream may already be closed or errored.
      }
    }

    if (receivedEvents === 0) {
      throw new Error('LLM_UNAVAILABLE');
    }

    logger.info('Prompt answered', { responseId });

    return responseId;
  } finally {
    invalidateModelCatalog(options.user_id);
  }
};

const FEEDBACK_MAX_ATTEMPTS = 3;
const FEEDBACK_RETRY_DELAY_MS = 250;
const FEEDBACK_TIMEOUT_MS = 3_000;
const FEEDBACK_GENERATION_PATTERN = /^(?:0|[1-9]\d{0,18})$/u;

export type FeedbackResult = 'failed' | 'recorded' | 'unavailable';

export const sendFeedback = async (
  options: FeedbackOptions,
): Promise<FeedbackResult> => {
  const chatbotUrl = getChatbotUrl();
  const apiKey = getApiKey();

  if (chatbotUrl === null || apiKey === null) {
    logger.error('Cannot send feedback: chatbot URL or API key not configured');

    return 'failed';
  }

  let generation: string | undefined;
  try {
    // Storage finishes asynchronously after streaming. Only a missing response
    // is retryable; never recreate it from cached Discord text.
    const signal = AbortSignal.timeout(FEEDBACK_TIMEOUT_MS);
    for (let attempt = 1; attempt <= FEEDBACK_MAX_ATTEMPTS; attempt += 1) {
      const result = await fetch(`${chatbotUrl}/chat/feedback`, {
        body: JSON.stringify(sanitizeOptions(options)),
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': apiKey,
          ...(generation !== undefined && {
            'X-Feedback-Generation': generation,
          }),
        },
        method: 'POST',
        signal,
      });
      await result.body?.cancel();
      if (result.ok) return 'recorded';
      if (result.status !== 404) {
        logger.error(`Failed sending feedback: HTTP ${result.status}`);
        return 'failed';
      }
      const token = result.headers.get('X-Feedback-Generation');
      if (token === null || !FEEDBACK_GENERATION_PATTERN.test(token)) {
        return 'unavailable';
      }
      // A later 404 can permit another attempt, never advance the deletion fence.
      generation ??= token;
      if (attempt < FEEDBACK_MAX_ATTEMPTS) {
        await delay(FEEDBACK_RETRY_DELAY_MS, undefined, { signal });
      }
    }
    return 'unavailable';
  } catch (error) {
    // Timing out while storage is still pending is "not available yet".
    if (generation !== undefined) return 'unavailable';
    logger.error(`Failed sending feedback (${errorCategory(error)})`);
    return 'failed';
  }
};

// The API refuses longer texts.
const MAX_FOLLOW_UP_QUESTION_LENGTH = 2_000;
const MAX_FOLLOW_UP_ANSWER_LENGTH = 8_000;
const FollowUpsSchema = z.object({ suggestions: z.array(z.string().min(1)) });

export type FollowUpOptions = {
  answer: string;
  conversationId: string;
  inferenceModel: string | undefined;
  question: string;
  userId: string;
};

// Questions the student may ask next. An optional extra: any failure gives none.
export const fetchFollowUps = async ({
  answer,
  conversationId,
  inferenceModel,
  question,
  userId,
}: FollowUpOptions): Promise<string[]> => {
  const chatbotUrl = getChatbotUrl();
  if (chatbotUrl === null || getApiKey() === null) {
    return [];
  }

  try {
    const result = await fetchWithTimeout(`${chatbotUrl}/chat/suggestions`, {
      body: JSON.stringify({
        answer: answer.slice(0, MAX_FOLLOW_UP_ANSWER_LENGTH),
        provider_model: inferenceModel,
        question: question.slice(0, MAX_FOLLOW_UP_QUESTION_LENGTH),
        user_id: userId,
      }),
      headers: { ...authHeaders(), 'X-Conversation-Id': conversationId },
      method: 'POST',
    });
    if (!result.ok) {
      await result.body?.cancel();
      logger.warn(`Failed getting follow-ups: HTTP ${result.status}`);
      return [];
    }
    return FollowUpsSchema.parse(await result.json()).suggestions;
  } catch (error) {
    logger.warn(`Failed getting follow-ups (${errorCategory(error)})`);
    return [];
  }
};

const fetchModelCatalog = async (
  userId: string,
  chatbotUrl: string,
  apiKey: string,
): Promise<ModelCatalog | null> => {
  try {
    const url = new URL(`${chatbotUrl}/chat/models`);
    url.searchParams.set('user_id', userId);
    url.searchParams.set('interface', 'discord');
    const result = await fetchWithTimeout(url, {
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
      },
    });

    if (!result.ok || !result.body || result.status !== 200) {
      setNewest(modelCatalogFailures, userId, Date.now());
      capMap(modelCatalogFailures, MODEL_CATALOG_CACHE_LIMIT);
      return null;
    }

    const catalog = ModelCatalogResponseSchema.parse(await result.json());
    modelCatalogFailures.delete(userId);
    setNewest(modelCatalogCache, userId, {
      expiresAt: Date.now() + MODEL_CATALOG_CACHE_MS,
      value: catalog,
    });
    capMap(modelCatalogCache, MODEL_CATALOG_CACHE_LIMIT);
    return catalog;
  } catch (error) {
    logger.error(`Failed getting supported models\n${String(error)}`);
    setNewest(modelCatalogFailures, userId, Date.now());
    capMap(modelCatalogFailures, MODEL_CATALOG_CACHE_LIMIT);
    return null;
  }
};

export const getSupportedModels = async (userId: string) => {
  const chatbotUrl = getChatbotUrl();
  const apiKey = getApiKey();

  if (chatbotUrl === null || apiKey === null) {
    return null;
  }

  const cached = modelCatalogCache.get(userId);
  if (cached !== undefined && cached.expiresAt > Date.now()) {
    return cached.value;
  }

  const failedAt = modelCatalogFailures.get(userId);
  if (
    failedAt !== undefined &&
    Date.now() - failedAt < MODEL_CATALOG_FAILURE_RETRY_MS
  ) {
    return null;
  }

  // Autocomplete can fire several times per second; share one request per user
  // instead of starting a new one until the first succeeds or fails.
  const inFlight = modelCatalogRequests.get(userId);
  if (inFlight !== undefined) {
    return inFlight;
  }

  const request = fetchModelCatalog(userId, chatbotUrl, apiKey);
  modelCatalogRequests.set(userId, request);

  try {
    return await request;
  } finally {
    if (modelCatalogRequests.get(userId) === request) {
      modelCatalogRequests.delete(userId);
    }
  }
};

export const getValidatedInferenceModel = async (
  userId: string,
  configuredModel: string | undefined,
): Promise<string | undefined> => {
  if (configuredModel === undefined) {
    return undefined;
  }
  const catalog = await getSupportedModels(userId);
  if (
    catalog === null ||
    catalog.models.some(
      ({ availability, id }) =>
        id === configuredModel && isFreeModelSelectable({ availability }),
    )
  ) {
    return configuredModel;
  }
  logger.warn(
    `Ignoring unsupported configured inference model: ${configuredModel}`,
  );
  return catalog.models.find(isFreeModelSelectable)?.id;
};
