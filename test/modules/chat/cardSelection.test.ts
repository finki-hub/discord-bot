import { describe, expect, test } from 'vitest';

import {
  parseWidgets,
  selectRooms,
} from '@/modules/chat/utils/cardSelection.js';

const rooms = parseWidgets([
  {
    rooms: [
      { building: 'МФ', floor: '2', name: '224' },
      { building: 'ТМФ', floor: '1', name: '224' },
      { building: 'Анекс на ФЕИТ', floor: '1', name: 'Ф12' },
    ],
    type: 'rooms',
  },
]);

describe('the room cards', () => {
  test('show the room the answer names', () => {
    expect(selectRooms(rooms, 'Кабинетот е Ф12.')).toMatchObject([
      { building: 'Анекс на ФЕИТ', name: 'Ф12' },
    ]);
  });

  test('take no building from the address of a page', () => {
    const twins = parseWidgets([
      {
        rooms: [
          { building: 'ФИНКИ', name: '200' },
          { building: 'ТМФ', name: '200' },
        ],
        type: 'rooms',
      },
    ]);

    expect(
      selectRooms(twins, 'Room 200. See https://finki.ukim.mk/raspored'),
    ).toHaveLength(0);
    expect(selectRooms(twins, 'Room 200 in TMF.')).toMatchObject([
      { building: 'ТМФ' },
    ]);
  });

  test('of two rooms with one name, show the one in the building the answer names', () => {
    expect(
      selectRooms(rooms, 'Кабинетот е 224 во ТМФ, на првиот кат.'),
    ).toMatchObject([{ building: 'ТМФ', name: '224' }]);
    expect(selectRooms(rooms, 'Предавањата се во 224 (МФ).')).toMatchObject([
      { building: 'МФ', name: '224' },
    ]);
  });

  test('of two rooms with one name, show none when the answer names no building', () => {
    expect(selectRooms(rooms, 'Кабинетот е 224.')).toEqual([]);
  });

  test('show nothing for a room the answer leaves out', () => {
    expect(selectRooms(rooms, 'Нема информации.')).toEqual([]);
  });
});
