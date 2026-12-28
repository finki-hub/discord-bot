import { type Client, Collection, Status } from 'discord.js';
import { rm, writeFile } from 'node:fs/promises';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { startHeartbeat } from '@/core/utils/heartbeat.js';

vi.mock('node:fs/promises', () => ({
  rm: vi.fn<() => Promise<void>>(async () => {}),
  writeFile: vi.fn<() => Promise<void>>(async () => {}),
}));

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

it('beats only while the bot is connected to Discord', async () => {
  const shard = { status: Status.Ready };
  const client = {
    isReady: () => true,
    ws: { shards: new Collection([[0, shard]]) },
  } as unknown as Client;

  await startHeartbeat(client);
  expect(rm).toHaveBeenCalledOnce();

  await vi.advanceTimersByTimeAsync(60_000);
  expect(writeFile).toHaveBeenCalledTimes(2);

  shard.status = Status.Connecting;
  await vi.advanceTimersByTimeAsync(60_000);
  expect(writeFile).toHaveBeenCalledTimes(2);
});
