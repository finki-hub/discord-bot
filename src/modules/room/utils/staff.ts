import { getRooms } from '@/modules/room/utils/data.js';
import { getStaff } from '@/modules/staff/utils/data.js';

import { type Room } from '../schemas/Room.js';

const OFFICE = 'Кабинет';

// The active staff whose office it is. The staff list names the room without
// its building, so of the rooms sharing a name only an office counts.
export const getRoomStaff = ({ id, name }: Room) => {
  const namesakes = getRooms().filter((room) => room.name === name);
  const office =
    namesakes.length === 1
      ? namesakes[0]
      : namesakes.find(({ type }) => type === OFFICE);

  return office?.id === id
    ? getStaff().filter(({ active, cabinet }) => active && cabinet === name)
    : [];
};
