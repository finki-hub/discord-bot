import { setTimeout as delay } from 'node:timers/promises';

const RETRY_DELAY_MS = 1_000;
const MAX_RETRIES = 15;
// The connection was never made, so the API has not seen the request.
const UNREACHABLE_CODES: ReadonlySet<unknown> = new Set([
  'EAI_AGAIN',
  'ECONNREFUSED',
  'EHOSTUNREACH',
  'ENOTFOUND',
]);

const isUnreachable = (error: unknown): boolean =>
  error instanceof TypeError &&
  error.cause instanceof Error &&
  'code' in error.cause &&
  UNREACHABLE_CODES.has(error.cause.code);

type FetchOptions = NonNullable<Parameters<typeof fetch>[1]> & {
  signal: AbortSignal;
};

// The API is away for some seconds while a new version starts. A request that
// could not reach it is repeated until then, within the caller's time limit.
export const fetchWhenUp = async (
  input: string | URL,
  init: FetchOptions,
): Promise<Response> => {
  for (let retries = 0; ; retries += 1) {
    try {
      return await fetch(input, init);
    } catch (error) {
      if (retries === MAX_RETRIES || !isUnreachable(error)) {
        throw error;
      }
    }

    await delay(RETRY_DELAY_MS, undefined, { signal: init.signal });
  }
};
