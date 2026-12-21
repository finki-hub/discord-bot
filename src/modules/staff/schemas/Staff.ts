import { z } from 'zod';

import { optionalText, optionalUrl } from '@/common/schemas/directus.js';

export const StaffSchema = z.object({
  active: z.boolean(),
  cabinet: optionalText,
  consultations: optionalUrl,
  courses: optionalUrl,
  email: optionalText.pipe(z.email().optional()),
  name: z.string(),
  // Only decoration, so a bad address costs the photo and not the staff.
  photo: optionalUrl.catch(undefined),
  position: z.string(),
  profile: optionalUrl,
  title: z.string(),
});

export type Staff = z.infer<typeof StaffSchema>;
