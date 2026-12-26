import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { fetchWhenUp } from '@/modules/chat/utils/fetchWhenUp.js';

vi.mock(import('node:timers/promises'), async (original) => ({
  ...(await original()),
  setTimeout: vi
    .fn<() => Promise<undefined>>()
    .mockResolvedValue(undefined) as never,
}));

const failure = (code: string) =>
  new TypeError('fetch failed', {
    cause: Object.assign(new Error('connect'), { code }),
  });

describe('fetchWhenUp', () => {
  const fetchMock = vi.fn<typeof fetch>();
  const { signal } = new AbortController();

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('repeats a request that could not reach the API', async () => {
    const response = new Response('ok');
    fetchMock
      .mockRejectedValueOnce(failure('ECONNREFUSED'))
      .mockRejectedValueOnce(failure('ENOTFOUND'))
      .mockResolvedValueOnce(response);

    await expect(fetchWhenUp('https://api.test/', { signal })).resolves.toBe(
      response,
    );
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('does not repeat a request the API may have seen', async () => {
    fetchMock.mockRejectedValue(failure('ECONNRESET'));

    await expect(fetchWhenUp('https://api.test/', { signal })).rejects.toThrow(
      'fetch failed',
    );
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it('gives up when the API stays away', async () => {
    fetchMock.mockRejectedValue(failure('ECONNREFUSED'));

    await expect(fetchWhenUp('https://api.test/', { signal })).rejects.toThrow(
      'fetch failed',
    );
    expect(fetchMock).toHaveBeenCalledTimes(16);
  });
});
