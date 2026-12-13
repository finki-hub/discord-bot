import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { z } from 'zod';

import { loadCatalogFile } from '@/common/utils/data.js';

const RoomsSchema = z.array(z.object({ name: z.string() }));

const load = async (onLoaded: (data: Array<{ name: string }>) => void) =>
  loadCatalogFile({
    file: 'rooms.json',
    label: 'rooms',
    onLoaded,
    schema: RoomsSchema,
  });

describe('Directus reads', () => {
  let directory: string;

  beforeEach(async () => {
    directory = await mkdtemp(path.join(tmpdir(), 'snapshots-'));
    vi.stubEnv('SNAPSHOT_DIR', directory);
  });

  afterEach(async () => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    await rm(directory, { force: true, recursive: true });
  });

  test('start from the last good read when Directus is down', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json([{ name: 'Б2.2' }])),
    );
    await expect(load(() => {})).resolves.toBe(true);

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('fetch failed');
      }),
    );
    const onLoaded = vi.fn<(data: Array<{ name: string }>) => void>();

    await expect(load(onLoaded)).resolves.toBe(false);
    expect(onLoaded).toHaveBeenCalledWith([{ name: 'Б2.2' }]);
  });

  test('fail as before without a saved read', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('', { status: 503 })),
    );

    await expect(load(() => {})).rejects.toThrow('503');
  });
});
