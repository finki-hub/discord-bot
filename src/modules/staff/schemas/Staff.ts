import { z } from 'zod';

import {
  optionalText,
  optionalUrl,
  rowWithoutInvalid,
} from '@/common/schemas/directus.js';

const StaffRowSchema = z.object({
  active: z.boolean(),
  cabinet: optionalText,
  consultations: optionalUrl,
  courses: optionalUrl,
  email: optionalText.pipe(z.email().optional()),
  id: z.number(),
  name: z.string(),
  // Only decoration, so a bad address costs the photo and not the staff.
  photo: optionalUrl.catch(undefined),
  position: z.string(),
  profile: optionalUrl,
  title: z.string(),
});

export const StaffSchema = rowWithoutInvalid('staff', StaffRowSchema, [
  'consultations',
  'courses',
  'email',
  'profile',
]);

// A class of the current timetable, by its teachers and their names there,
// which are not always the names in the staff list.
export const StaffClassSchema = z.object({
  staff: z.array(
    z.object({
      staff: z.number(),
      teacher: z.string(),
    }),
  ),
});

export type Staff = z.infer<typeof StaffSchema>;

export type StaffClass = z.infer<typeof StaffClassSchema>;
