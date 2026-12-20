import { z } from 'zod';

import {
  loadDirectusJson,
  schedulePeriodicReload,
} from '@/common/utils/data.js';
import { getDirectusUrl } from '@/configuration/environment.js';

import { clearTransformedSessions } from './cache.js';
import { compareSessionsNewestFirst } from './order.js';

const state: { sessions: Record<string, string> } = {
  sessions: {},
};

// Each session's name and its stable link, which Directus redirects to the
// session's current schedule file.
const SessionsSchema = z
  .array(z.object({ link: z.string(), name: z.string() }))
  .transform((rows) =>
    Object.fromEntries(
      rows
        .toSorted((left, right) =>
          compareSessionsNewestFirst(left.name, right.name),
        )
        .map(({ link, name }) => [name, `${getDirectusUrl()}${link}`]),
    ),
  );

export const reloadSessions = async () => {
  await loadDirectusJson({
    label: 'sessions',
    onLoaded: (data: Record<string, string>) => {
      state.sessions = data;
      clearTransformedSessions();
    },
    path: '/exam-sessions',
    schema: SessionsSchema,
  });
};

export const startPeriodicReload = () => {
  schedulePeriodicReload({
    label: 'sessions',
    reload: reloadSessions,
  });
};

export const getSessions = (): Record<string, string> => state.sessions;
