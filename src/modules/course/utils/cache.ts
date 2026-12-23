import type { SearchEntry } from '@/common/utils/searchRank.js';

type CourseSearch = {
  readonly abbreviations: SearchEntry[];
  readonly names: SearchEntry[];
};

const state: { courseSearch: CourseSearch | null } = {
  courseSearch: null,
};

export const getCourseSearch = () => state.courseSearch;

export const setCourseSearch = (search: CourseSearch): void => {
  state.courseSearch = search;
};

export const clearCourseSearch = () => {
  state.courseSearch = null;
};
