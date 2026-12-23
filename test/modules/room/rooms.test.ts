import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

import { getRoomComponent } from '@/modules/room/components/components.js';
import { type Room, RoomSchema } from '@/modules/room/schemas/Room.js';
import {
  getRooms,
  getRoomTimetable,
  reloadRooms,
} from '@/modules/room/utils/data.js';
import { labels } from '@/translations/labels.js';

const row = {
  capacity: 60,
  description: null,
  floor: 0,
  id: 51,
  location: 'Бараки',
  mrbs: null,
  name: 'Б2.1',
  type: 'Предавална',
};

const textOf = (room: Room) => JSON.stringify(getRoomComponent(room).toJSON());

describe('the room card', () => {
  test('puts the known facts under the name and names the ground floor', () => {
    expect(textOf(RoomSchema.parse(row))).toContain(
      String.raw`## Б2.1 (Бараки)\n-# Предавална  •  ${labels.groundFloor}  •  60 ${labels.seats}`,
    );
  });

  test('has a button for its timetable', () => {
    const url = 'https://timetables.finki-hub.com/?view=classroom&entity=223';
    const text = JSON.stringify(
      getRoomComponent(RoomSchema.parse(row), { timetable: url }).toJSON(),
    );

    expect(text).toContain(labels.timetable);
    expect(text).toContain(url);
  });

  test('leaves out what is not known', () => {
    const text = textOf(
      RoomSchema.parse({ ...row, capacity: null, floor: null }),
    );

    expect(text).toContain('-# Предавална"');
    expect(text).not.toContain(labels.timetable);
  });
});

const stubDirectus = (slots: () => Response) => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) =>
      url.includes('/timetable_slots')
        ? slots()
        : Response.json({ data: [row, { ...row, id: 60 }] }),
    ),
  );
};

describe('the timetable of a room', () => {
  // Without a saved copy, so a failed read reaches the names in memory.
  beforeEach(() => {
    vi.stubEnv('SNAPSHOT_DIR', '');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  test('links the room by its name in the timetable, and survives a failed read', async () => {
    stubDirectus(() =>
      Response.json({ data: [{ classroom: 'Б 2.1', room: 51 }] }),
    );
    await reloadRooms();

    const link = `https://timetables.finki-hub.com/?view=classroom&entity=${encodeURIComponent('Б 2.1')}`;

    expect(getRooms().map((room) => getRoomTimetable(room))).toEqual([
      link,
      undefined,
    ]);

    stubDirectus(() => new Response('', { status: 503 }));

    await expect(reloadRooms()).resolves.toBeUndefined();
    expect(getRooms().map((room) => getRoomTimetable(room))).toEqual([
      link,
      undefined,
    ]);
  });
});
