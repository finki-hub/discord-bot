export const ACCREDITATION_YEARS = ['2023', '2018'] as const;

export type AccreditationYear = (typeof ACCREDITATION_YEARS)[number];

// Each accreditation's study programs, in the order the card lists them,
// with the abbreviations FINKI uses. courses.json gives a course's place in
// a program as `<year>-state-<program>`.
export const STUDY_PROGRAMS: Record<
  AccreditationYear,
  Record<string, string>
> = {
  '2018': {
    imb: 'ИМБ',
    ke: 'КЕ',
    ki: 'КИ',
    kn: 'КН',
    pit: 'ПИТ',
    seis: 'СЕИС',
    siis: 'СИИС',
  },
  '2023': {
    ie: 'ИЕ',
    imb: 'ИМБ',
    ki: 'КИ',
    kn: 'КН',
    pit: 'ПИТ',
    seis: 'СЕИС',
    siis: 'СИИС',
    ssp: 'ССП',
  },
};

export const ACCREDITATION_FIELDS = [
  'available',
  'available-from',
  'available-until',
  'code',
  'credits',
  'level',
  'name',
  'prerequisite',
  'semester',
] as const;

export type AccreditationField = (typeof ACCREDITATION_FIELDS)[number];

export const accreditationKey = (
  year: AccreditationYear,
  field: AccreditationField,
) => `${year}-${field}` as const;
