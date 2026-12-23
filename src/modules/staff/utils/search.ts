import { closestEntry } from '@/common/utils/searchRank.js';
import { transliterateEntries } from '@/common/utils/transliteration.js';
import { getStaff } from '@/modules/staff/utils/data.js';

export const getClosestStaff = (professor: string) =>
  closestEntry(
    transliterateEntries(getStaff().map(({ name }) => [name, name])),
    professor,
  );
