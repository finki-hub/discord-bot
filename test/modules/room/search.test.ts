import { expect, test, vi } from 'vitest';

import {
  getClosestRoom,
  getNearestRooms,
  suggestRooms,
} from '@/modules/room/utils/search.js';

const ROOMS = [
  { location: 'ТМФ', name: '2', type: 'Лабораторија' },
  { location: 'ТМФ', name: '13', type: 'Лабораторија' },
  { location: 'МФ', name: '123', type: 'Предавална' },
  { location: 'ТМФ', name: '200аб', type: 'Предавална' },
  { location: 'ТМФ', name: '203', type: 'Предавална' },
  { location: 'МФ', name: 'Амфитеатар', type: 'Предавална' },
  { location: 'ФИНКИ', name: 'Голем Амфитеатар', type: 'Предавална' },
  { location: 'Бараки', name: 'Б1', type: 'Предавална' },
  { location: 'Бараки', name: 'Б2.1', type: 'Предавална' },
  { location: 'Бараки', name: 'Б3.2', type: 'Предавална' },
];

vi.mock('@/modules/room/utils/data.js', () => ({
  getClassroom: ({ name }: { name: string }) =>
    name === 'Голем Амфитеатар' ? 'Амфитеатар ФИНКИ (А1)' : undefined,
  getRooms: () => ROOMS,
}));

test.each([
  ['200аб (ТМФ)', '200аб (ТМФ)'],
  ['2', '2 (ТМФ)'],
  ['200', '200аб (ТМФ)'],
  ['203 тмф', '203 (ТМФ)'],
  ['b2.1', 'Б2.1 (Бараки)'],
  ['3.2', 'Б3.2 (Бараки)'],
  ['барака 1', 'Б1 (Бараки)'],
  ['лаб 13', '13 (ТМФ)'],
  ['а1', 'Голем Амфитеатар (ФИНКИ)'],
  ['амф', 'Амфитеатар (МФ)'],
])('opens for "%s" the room %s', (text, name) => {
  expect(getClosestRoom(text)).toBe(name);
});

test.each(['323', '213', '20', '12', 'лаб', 'xyzxyz', ''])(
  'opens no room for "%s"',
  (text) => {
    expect(getClosestRoom(text)).toBeNull();
  },
);

test('suggests the rooms of a type, and those a number starts', () => {
  expect(suggestRooms('лаб')).toStrictEqual(['2 (ТМФ)', '13 (ТМФ)']);
  expect(suggestRooms('20')).toStrictEqual(['200аб (ТМФ)', '203 (ТМФ)']);
});

test('names no rooms near a number that none has', () => {
  expect(getNearestRooms('323')).toStrictEqual([]);
});
