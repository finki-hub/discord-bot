import {
  loadCatalogFile,
  schedulePeriodicReload,
} from '@/common/utils/data.js';

import { ACCREDITATION_YEARS } from '../constants.js';
import { type Course, CourseSchema } from '../schemas/Course.js';
import { clearCourseSearch } from './cache.js';

const state: { courses: Course[] } = {
  courses: [],
};

export const reloadCourses = async () => {
  await loadCatalogFile({
    file: 'courses.json',
    label: 'courses',
    onLoaded: (data: Course[]) => {
      state.courses = data;
      clearCourseSearch();
    },
    schema: CourseSchema.array(),
  });
};

export const startPeriodicReload = () => {
  schedulePeriodicReload({ label: 'courses', reload: reloadCourses });
};

export const getCourses = (): Course[] => state.courses;

export const getCourseNameVariants = (): Array<[string, string]> =>
  state.courses.flatMap((course) => {
    const variants: Array<[string, string]> = [[course.name, course.name]];

    for (const year of ACCREDITATION_YEARS) {
      const accreditationName = course[`${year}-name`];

      if (
        accreditationName !== undefined &&
        accreditationName !== course.name
      ) {
        variants.push([accreditationName, course.name]);
      }
    }

    return variants;
  });

// The other names a course card shows, by the field of courses.json.
const otherNames = (field: string) => (): Array<[string, string]> =>
  state.courses.flatMap((course) => {
    const other = course[field];

    return typeof other === 'string' && other.trim() !== ''
      ? [[other.trim(), course.name]]
      : [];
  });

export const getCourseAbbreviations = otherNames('abbreviation');

export const getCourseEnglishNames = otherNames('name-en');

export const getCourse = (name: string): Course | undefined =>
  state.courses.find(
    (course) => course.name.toLowerCase() === name.toLowerCase(),
  );
