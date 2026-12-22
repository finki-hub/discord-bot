import { z } from 'zod';

import {
  optionalNumberText,
  optionalText,
  optionalUrl,
  rowWithoutInvalid,
} from '@/common/schemas/directus.js';

const RoomRowSchema = z.object({
  capacity: optionalNumberText,
  description: optionalText,
  floor: optionalNumberText,
  id: z.number(),
  location: z.string(),
  mrbs: optionalUrl,
  name: z.string(),
  type: z.string(),
});

export const RoomSchema = rowWithoutInvalid('room', RoomRowSchema, ['mrbs']);

// A class of the current timetable, by its room and the room's name there.
export const RoomClassSchema = z.object({
  classroom: z.string(),
  room: z.number(),
});

export type Room = z.infer<typeof RoomSchema>;
