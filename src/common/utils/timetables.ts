const TIMETABLES_URL = 'https://timetables.finki-hub.com/';

// The Directus rule for the rows of the semester's current timetable.
export const CURRENT_TIMETABLE = {
  hidden: { _eq: false },
  main: { _eq: true },
};

// A page on the timetables site, by the entity's name in the timetable.
export const getTimetableUrl = (
  view: 'classroom' | 'teacher',
  entity: string,
) => `${TIMETABLES_URL}?view=${view}&entity=${encodeURIComponent(entity)}`;
