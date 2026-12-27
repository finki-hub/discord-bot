import { AsyncLocalStorage } from 'node:async_hooks';

// The languages of the other FINKI Hub sites: Macedonian, English, Albanian
// and Turkish.
export const LANGUAGES = ['mk', 'en', 'sq', 'tr'] as const;

export type Language = (typeof LANGUAGES)[number];

export const DEFAULT_LANGUAGE: Language = 'mk';

// The bot answers many servers at once, so the language belongs to the work done
// for one of them and not to the process.
const storage = new AsyncLocalStorage<Language>();

export const currentLanguage = (): Language =>
  storage.getStore() ?? DEFAULT_LANGUAGE;

export const withLanguage = <T>(language: Language, run: () => T): T =>
  storage.run(language, run);
