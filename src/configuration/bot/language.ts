import { DEFAULT_LANGUAGE, withLanguage } from '@/translations/language.js';

import { getConfigProperty } from './index.js';

// Runs the work for a server in the server's language. A direct message has no
// server to set one, so it gets the default.
export const runInGuildLanguage = async <T>(
  guildId: string | undefined,
  run: () => Promise<T>,
): Promise<T> =>
  withLanguage(
    guildId === undefined
      ? DEFAULT_LANGUAGE
      : await getConfigProperty('language', guildId),
    run,
  );
