import { z } from 'zod';

import { logger } from '@/common/logger/index.js';
import { getChatbotUrl } from '@/configuration/environment.js';
import { apiErrorFunctions } from '@/translations/api.js';

import { LinkSchema, LinksSchema } from '../schemas/Link.js';
import {
  QuestionSchema,
  QuestionsSchema,
  type SearchableQuestion,
  SearchableQuestionsSchema,
} from '../schemas/Question.js';

const CACHE_TTL = 60 * 1_000;
const FAILED_FETCH_RETRY_MS = 10_000;
const AUTOCOMPLETE_FETCH_TIMEOUT = 2_000;
const REQUEST_FETCH_TIMEOUT = 5_000;

type Cache<T> = null | { data: T; timestamp: number };

const cacheState: {
  linkNamesCache: Cache<string[]>;
  linkNamesFailedAt: number;
  questionsCache: Cache<SearchableQuestion[]>;
  questionsFailedAt: number;
} = {
  linkNamesCache: null,
  linkNamesFailedAt: 0,
  questionsCache: null,
  questionsFailedAt: 0,
};

const setQuestionsCache = (data: SearchableQuestion[]) => {
  cacheState.questionsCache = {
    data,
    timestamp: Date.now(),
  };
};

const setLinkNamesCache = (data: string[]) => {
  cacheState.linkNamesCache = {
    data,
    timestamp: Date.now(),
  };
};

const fetchWithTimeout = async (
  url: string,
  timeoutMs: number,
): Promise<Response> => {
  try {
    return await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
  } catch (error) {
    if (Error.isError(error) && error.name === 'TimeoutError') {
      throw new Error(`Request timeout after ${timeoutMs}ms`, { cause: error });
    }
    throw error;
  }
};

const getValidCacheData = <T>(cache: Cache<T>): null | T =>
  cache === null || Date.now() - cache.timestamp >= CACHE_TTL
    ? null
    : cache.data;

const getCachedData = <T>(cache: Cache<T>): null | T => cache?.data ?? null;

const isInFailureBackoff = (failedAt: number) =>
  Date.now() - failedAt < FAILED_FETCH_RETRY_MS;

type FailureTimestampKey = 'linkNamesFailedAt' | 'questionsFailedAt';

const setFailureTimestamp = (key: FailureTimestampKey, value: number) => {
  cacheState[key] = value;
};

export const getQuestions = async () => {
  const chatbotUrl = getChatbotUrl();

  if (chatbotUrl === null) {
    return null;
  }

  try {
    const result = await fetchWithTimeout(
      `${chatbotUrl}/questions/list`,
      REQUEST_FETCH_TIMEOUT,
    );

    return result.ok ? QuestionsSchema.parse(await result.json()) : null;
  } catch (error) {
    logger.error(apiErrorFunctions.getQuestionsError(error));

    return null;
  }
};

export const getSearchableQuestions = async (useCache = true) => {
  if (useCache) {
    const cached = getValidCacheData(cacheState.questionsCache);
    if (cached !== null) return cached;
    if (isInFailureBackoff(cacheState.questionsFailedAt)) {
      return getCachedData(cacheState.questionsCache);
    }
  }

  const chatbotUrl = getChatbotUrl();

  if (chatbotUrl === null) {
    return getCachedData(cacheState.questionsCache);
  }

  try {
    const result = await fetchWithTimeout(
      `${chatbotUrl}/questions/list`,
      AUTOCOMPLETE_FETCH_TIMEOUT,
    );

    if (!result.ok) {
      setFailureTimestamp('questionsFailedAt', Date.now());
      return getCachedData(cacheState.questionsCache);
    }

    const data = SearchableQuestionsSchema.parse(await result.json());

    setQuestionsCache(data);
    setFailureTimestamp('questionsFailedAt', 0);

    return data;
  } catch (error) {
    logger.error(apiErrorFunctions.getQuestionNamesError(error));
    setFailureTimestamp('questionsFailedAt', Date.now());
    return getCachedData(cacheState.questionsCache);
  }
};

export const getQuestion = async (name?: string) => {
  const chatbotUrl = getChatbotUrl();

  if (chatbotUrl === null || name === undefined) {
    return null;
  }

  try {
    const result = await fetchWithTimeout(
      `${chatbotUrl}/questions/name/${encodeURIComponent(name)}`,
      REQUEST_FETCH_TIMEOUT,
    );

    return result.ok ? QuestionSchema.parse(await result.json()) : null;
  } catch (error) {
    logger.error(apiErrorFunctions.getQuestionError(error));

    return null;
  }
};

export const getNthQuestion = async (index?: number) => {
  const chatbotUrl = getChatbotUrl();

  if (chatbotUrl === null || index === undefined) {
    return null;
  }

  try {
    const result = await fetchWithTimeout(
      `${chatbotUrl}/questions/nth/${index}`,
      REQUEST_FETCH_TIMEOUT,
    );

    return result.ok ? QuestionSchema.parse(await result.json()) : null;
  } catch (error) {
    logger.error(apiErrorFunctions.getNthQuestionError(error));

    return null;
  }
};

export const getLinks = async () => {
  const chatbotUrl = getChatbotUrl();

  if (chatbotUrl === null) {
    return null;
  }

  try {
    const result = await fetchWithTimeout(
      `${chatbotUrl}/links/list`,
      REQUEST_FETCH_TIMEOUT,
    );

    return result.ok ? LinksSchema.parse(await result.json()) : null;
  } catch (error) {
    logger.error(apiErrorFunctions.getLinksError(error));

    return null;
  }
};

export const getLinkNames = async (useCache = true) => {
  if (useCache) {
    const cached = getValidCacheData(cacheState.linkNamesCache);
    if (cached !== null) return cached;
    if (isInFailureBackoff(cacheState.linkNamesFailedAt)) {
      return getCachedData(cacheState.linkNamesCache);
    }
  }

  const chatbotUrl = getChatbotUrl();

  if (chatbotUrl === null) {
    return getCachedData(cacheState.linkNamesCache);
  }

  try {
    const result = await fetchWithTimeout(
      `${chatbotUrl}/links/names`,
      AUTOCOMPLETE_FETCH_TIMEOUT,
    );

    if (!result.ok) {
      setFailureTimestamp('linkNamesFailedAt', Date.now());
      return getCachedData(cacheState.linkNamesCache);
    }

    const data = z.array(z.string()).parse(await result.json());

    setLinkNamesCache(data);
    setFailureTimestamp('linkNamesFailedAt', 0);

    return data;
  } catch (error) {
    logger.error(apiErrorFunctions.getLinkNamesError(error));
    setFailureTimestamp('linkNamesFailedAt', Date.now());
    return getCachedData(cacheState.linkNamesCache);
  }
};

export const getLink = async (name?: string) => {
  const chatbotUrl = getChatbotUrl();

  if (chatbotUrl === null || name === undefined) {
    return null;
  }

  try {
    const result = await fetchWithTimeout(
      `${chatbotUrl}/links/name/${encodeURIComponent(name)}`,
      REQUEST_FETCH_TIMEOUT,
    );

    return result.ok ? LinkSchema.parse(await result.json()) : null;
  } catch (error) {
    logger.error(apiErrorFunctions.getLinkError(error));

    return null;
  }
};

export const getNthLink = async (index?: number) => {
  if (index === undefined) {
    return null;
  }

  const chatbotUrl = getChatbotUrl();

  if (chatbotUrl === null) {
    return null;
  }

  try {
    const result = await fetchWithTimeout(
      `${chatbotUrl}/links/nth/${index}`,
      REQUEST_FETCH_TIMEOUT,
    );

    return result.ok ? LinkSchema.parse(await result.json()) : null;
  } catch (error) {
    logger.error(apiErrorFunctions.getNthLinkError(error));

    return null;
  }
};
