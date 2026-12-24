const COURSES_SITE_URL = 'https://courses.finki-hub.com/';

// The enrolment simulator: what a student can enrol in next.
export const COURSE_SIMULATOR_URL = `${COURSES_SITE_URL}?page=simulator`;

// A course's page on the courses site, which opens it from its code or name.
// A name can be both a bachelor's and a master's course's, so a master's one
// says so.
export const getCourseSiteUrl = (
  codeOrName: string,
  { master = false }: { master?: boolean } = {},
) =>
  `${COURSES_SITE_URL}?${master ? 'cycle=master&' : ''}course=${encodeURIComponent(codeOrName)}`;
