import { expect, test, vi } from 'vitest';

import { getRoomComponent } from '@/modules/room/components/components.js';
import { type Room } from '@/modules/room/schemas/Room.js';
import { getRoomStaff } from '@/modules/room/utils/staff.js';

const room = (id: number, name: string, type: string) =>
  ({ id, location: 'ТМФ', name, type }) as Room;

const hall = room(1, '224', 'Предавална');
const office = room(2, '224', 'Кабинет');
const lab = room(3, 'СОЦД', 'Лабораторија');

vi.mock('@/modules/room/utils/data.js', () => ({
  getRooms: () => [hall, office, lab],
}));
vi.mock('@/modules/staff/utils/data.js', () => ({
  getStaff: () => [
    {
      active: true,
      cabinet: '224',
      name: 'Ана',
      profile: 'https://finki.ukim.mk/ana',
    },
    { active: false, cabinet: '224', name: 'Бојан' },
    { active: true, cabinet: 'СОЦД', name: 'Васил' },
    { active: true, name: 'Горан' },
  ],
}));

const textOf = (of: Room) =>
  JSON.stringify(getRoomComponent(of, { staff: getRoomStaff(of) }).toJSON());

const namesIn = (of: Room) => getRoomStaff(of).map(({ name }) => name);

test('finds the active staff of an office, not of a hall with its name', () => {
  expect(namesIn(office)).toStrictEqual(['Ана']);
  expect(namesIn(hall)).toStrictEqual([]);
  expect(namesIn(lab)).toStrictEqual(['Васил']);
});

test('names the staff on the card with their profiles', () => {
  expect(textOf(office)).toContain(
    '**Кадар:** [Ана](https://finki.ukim.mk/ana)',
  );
  expect(textOf(hall)).not.toContain('Кадар');
});
