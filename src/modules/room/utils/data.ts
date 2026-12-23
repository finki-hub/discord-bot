import {
  loadDirectusItems,
  schedulePeriodicReload,
} from '@/common/utils/data.js';
import {
  CURRENT_TIMETABLE,
  getTimetableUrl,
} from '@/common/utils/timetables.js';
import {
  type Room,
  RoomClassSchema,
  RoomSchema,
} from '@/modules/room/schemas/Room.js';

const ROOM_FIELDS = [
  'capacity',
  'description',
  'floor',
  'id',
  'location',
  'mrbs',
  'name',
  'type',
];

const state: { classrooms: Map<number, string>; rooms: Room[] } = {
  classrooms: new Map(),
  rooms: [],
};

// The names the current timetable gives its rooms. The room cards only lose
// their timetable link without them, so a failure (already logged) is let go.
const reloadClassrooms = async () => {
  try {
    await loadDirectusItems({
      collection: 'timetable_slots',
      fields: ['classroom', 'room'],
      filter: {
        classroom: { _nempty: true },
        room: { _nnull: true },
        timetable: CURRENT_TIMETABLE,
      },
      label: 'classrooms',
      onLoaded: (data: Array<{ classroom: string; room: number }>) => {
        state.classrooms = new Map(
          data.map(({ classroom, room }) => [room, classroom]),
        );
      },
      schema: RoomClassSchema.array(),
    });
  } catch {
    // The last names read stay in use.
  }
};

const loadRooms = async () => {
  await loadDirectusItems({
    collection: 'rooms',
    fields: ROOM_FIELDS,
    label: 'rooms',
    onLoaded: (data: Room[]) => {
      state.rooms = data;
    },
    schema: RoomSchema.array(),
  });
};

export const reloadRooms = async () => {
  await Promise.all([loadRooms(), reloadClassrooms()]);
};

export const startPeriodicReload = () => {
  schedulePeriodicReload({
    label: 'rooms',
    reload: reloadRooms,
  });
};

export const getRooms = (): Room[] => state.rooms;

// What the current timetable calls the room.
export const getClassroom = ({ id }: Room) => state.classrooms.get(id);

// The room's page on the timetables site, when the current timetable has
// classes in it.
export const getRoomTimetable = (room: Room) => {
  const classroom = getClassroom(room);

  return classroom === undefined
    ? undefined
    : getTimetableUrl('classroom', classroom);
};
