import { writeFile } from 'node:fs/promises';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { startHeartbeat } from '@/core/utils/heartbeat.js';

vi.mock('node:fs/promises', () => ({
  writeFile: vi.fn<() => Promise<void>>(async () => {}),
}));

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

it('beats only while the bot is connected to Discord', async () => {
  let connected = true;
  startHeartbeat(() => connected);

  await vi.advanceTimersByTimeAsync(60_000);
  expect(writeFile).toHaveBeenCalledTimes(2);

  connected = false;
  await vi.advanceTimersByTimeAsync(60_000);
  expect(writeFile).toHaveBeenCalledTimes(2);
});
