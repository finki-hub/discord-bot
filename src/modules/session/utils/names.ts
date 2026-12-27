import { translateTerm } from '@/translations/dictionaries.js';

const SESSION_REGEX = /^(?<year>\d{4}\/\d{4}) (?<period>.+)$/u;

// "2025/2026 Јуни" in the current language.
export const sessionDisplayName = (name: string): string => {
  const { period, year } = SESSION_REGEX.exec(name)?.groups ?? {};

  return year === undefined || period === undefined
    ? name
    : `${year} ${translateTerm(period)}`;
};
