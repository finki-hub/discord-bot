import { z } from 'zod';

// Whole days as YYYY-MM-DD, both included.
export const CalendarEventSchema = z.object({
  ends: z.iso.date(),
  name: z.string().trim().min(1),
  starts: z.iso.date(),
});

export type CalendarEvent = z.infer<typeof CalendarEventSchema>;
