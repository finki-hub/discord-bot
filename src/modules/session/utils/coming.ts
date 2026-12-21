import { z } from 'zod';

import { logger } from '@/common/logger/index.js';
import { callMcpTool } from '@/common/utils/mcp.js';
import { errorCategory } from '@/common/utils/safeError.js';

const ACADEMIC_YEAR_REGEX = /^\d{4}\/\d{4}\s+/u;

// Later sessions are not the one asked about yet.
const DAYS_AHEAD = 60;

const ComingSchema = z.object({
  coming: z
    .array(
      z.object({
        ends: z.iso.date(),
        session: z.string(),
        starts: z.iso.date(),
      }),
    )
    .default([]),
});

export type ComingSession = z.infer<typeof ComingSchema>['coming'][number];

const periodOf = (session: string) => session.replace(ACADEMIC_YEAR_REGEX, '');

// The session of the same period about to start, when its schedule is not
// published and the chosen one is the newest there is: whoever asks for the
// second midterm in December means the coming one. `sessions` are the
// published ones, newest first.
export const getUnpublishedComingSession = async (
  chosen: string,
  sessions: readonly string[],
  today = Temporal.Now.plainDateISO('Europe/Skopje'),
): Promise<ComingSession | null> => {
  const period = periodOf(chosen);

  if (sessions.find((session) => periodOf(session) === period) !== chosen) {
    return null;
  }

  try {
    const { coming } = ComingSchema.parse(
      await callMcpTool('list_exam_session_schedules', {
        limit: 1,
        query: period,
      }),
    );
    const latestStart = today.add({ days: DAYS_AHEAD }).toString();
    const next = coming.find(
      (item) => periodOf(item.session) === period && item.starts <= latestStart,
    );

    return next === undefined || sessions.includes(next.session) ? null : next;
  } catch (error) {
    logger.warn(`Failed reading the coming sessions (${errorCategory(error)})`);

    return null;
  }
};
