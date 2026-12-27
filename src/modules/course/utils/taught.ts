import { extractParticipants } from '../components/utils.js';
import { ACCREDITATION_YEARS } from '../constants.js';
import { type Course } from '../schemas/Course.js';
import { getCourses } from './data.js';
import { courseDisplayName } from './names.js';

const isActive = (course: Course) =>
  ACCREDITATION_YEARS.some((year) => course[`${year}-available`]);

// The active courses somebody teaches, the most enrolled first. The course
// list only says which undergraduate ones are active.
export const getCoursesTaughtBy = (staffName: string): string[] =>
  getCourses()
    .filter(
      (course) =>
        isActive(course) &&
        [...course.professors, ...course.assistants].some((name) =>
          name.includes(staffName),
        ),
    )
    .map((course) => ({
      enrolled: extractParticipants(course)[0]?.count ?? 0,
      name: courseDisplayName(course),
    }))
    .toSorted((a, b) => b.enrolled - a.enrolled)
    .map(({ name }) => name);
