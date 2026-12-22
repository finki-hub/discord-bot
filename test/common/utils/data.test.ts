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

  describe('after a restart', () => {
    const file = 'restart.json';

    // The URLs already loaded are kept in the module, so a restart is a new
    // copy of it.
    const restart = async () => {
      vi.resetModules();
      const data = await import('@/common/utils/data.js');

      return async (onLoaded: (data: Array<{ name: string }>) => void) =>
        data.loadCatalogFile({
          file,
          label: 'rooms',
          onLoaded,
          schema: RoomsSchema,
        });
    };

    const saveCopy = async (content: unknown) => {
      vi.stubGlobal(
        'fetch',
        vi.fn(async () => Response.json(content)),
      );
      await loadCatalogFile({
        file,
        label: 'rooms',
        onLoaded: () => {},
        schema: z.unknown(),
      });
    };

    test('use the saved copy without waiting, then the fresh data', async () => {
      await saveCopy([{ name: 'saved' }]);
      const answer = Promise.withResolvers<Response>();
      vi.stubGlobal(
        'fetch',
        vi.fn(async () => answer.promise),
      );
      const loadAgain = await restart();
      const onLoaded = vi.fn<(data: Array<{ name: string }>) => void>();

      await expect(loadAgain(onLoaded)).resolves.toBe(false);
      expect(onLoaded).toHaveBeenCalledExactlyOnceWith([{ name: 'saved' }]);

      answer.resolve(Response.json([{ name: 'fresh' }]));

      await vi.waitFor(() => {
        expect(onLoaded).toHaveBeenLastCalledWith([{ name: 'fresh' }]);
      });

      // A later load, such as /config reload, waits for the fresh data.
      vi.stubGlobal(
        'fetch',
        vi.fn(async () => Response.json([{ name: 'fresher' }])),
      );

      await expect(loadAgain(onLoaded)).resolves.toBe(true);
      expect(onLoaded).toHaveBeenLastCalledWith([{ name: 'fresher' }]);
    });

    test('keep the saved copy when Directus stays down', async () => {
      await saveCopy([{ name: 'saved' }]);
      const fetchMock = vi.fn<() => Promise<Response>>(
        async () => new Response('', { status: 503 }),
      );
      vi.stubGlobal('fetch', fetchMock);
      const loadAgain = await restart();
      const onLoaded = vi.fn<(data: Array<{ name: string }>) => void>();

      await expect(loadAgain(onLoaded)).resolves.toBe(false);
      await vi.waitFor(() => {
        expect(fetchMock).toHaveBeenCalledOnce();
      });
      expect(onLoaded).toHaveBeenCalledExactlyOnceWith([{ name: 'saved' }]);
    });

    test('wait for the fresh data when the saved copy does not fit', async () => {
      await saveCopy([{ title: 'an older version' }]);
      vi.stubGlobal(
        'fetch',
        vi.fn(async () => Response.json([{ name: 'fresh' }])),
      );
      const loadAgain = await restart();
      const onLoaded = vi.fn<(data: Array<{ name: string }>) => void>();

      await expect(loadAgain(onLoaded)).resolves.toBe(true);
      expect(onLoaded).toHaveBeenCalledExactlyOnceWith([{ name: 'fresh' }]);
    });
  });

  test('fail as before without a saved read', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('', { status: 503 })),
    );

    await expect(load(() => {})).rejects.toThrow('503');
  });
});
