import type { ChatInputCommandInteraction } from 'discord.js';

import { beforeEach, expect, test, vi } from 'vitest';

import { resultOf } from '@/common/services/interactionResult.js';
import { getCommonCommand } from '@/modules/room/utils/roomCommand.js';

const { getRooms } = vi.hoisted(() => ({
  getRooms:
    vi.fn<() => Array<{ location: string; name: string; type: string }>>(),
}));

vi.mock('@/modules/room/utils/data.js', () => ({
  getClassroom: () => {},
  getRooms,
  getRoomTimetable: () => null,
}));
vi.mock('@/modules/room/utils/staff.js', () => ({ getRoomStaff: () => [] }));
vi.mock('@/modules/room/components/components.js', () => ({
  getRoomComponent: () => ({}),
}));

const run = async (room: string) => {
  const interaction = {
    deferred: true,
    deleteReply: async () => {},
    editReply: async () => {},
    followUp: async () => {},
    options: { getString: () => room, getUser: () => null },
  } as unknown as ChatInputCommandInteraction;
  await getCommonCommand('room').execute(interaction);
  return resultOf(interaction);
};

beforeEach(() => {
  getRooms.mockReturnValue([
    { location: 'МФ', name: 'Амфитеатар', type: 'Предавална' },
  ]);
});

test('names the room as it is called, not as it was typed', async () => {
  await expect(run('амфитеатар')).resolves.toStrictEqual({
    item: 'Амфитеатар',
    outcome: 'ok',
  });
});

test('says a room was not found without saying what was typed', async () => {
  await expect(run('private text')).resolves.toStrictEqual({
    outcome: 'not_found',
  });
});

test('says the rooms are unavailable when none are loaded', async () => {
  getRooms.mockReturnValue([]);

  await expect(run('амфитеатар')).resolves.toStrictEqual({
    outcome: 'unavailable',
  });
});
