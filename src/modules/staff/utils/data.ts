import {
  loadDirectusItems,
  schedulePeriodicReload,
} from '@/common/utils/data.js';
import {
  CURRENT_TIMETABLE,
  getTimetableUrl,
} from '@/common/utils/timetables.js';

import {
  type Staff,
  type StaffClass,
  StaffClassSchema,
  StaffSchema,
} from '../schemas/Staff.js';
import { clearTransformedProfessors } from './cache.js';

const STAFF_FIELDS = [
  'active',
  'cabinet',
  'consultations',
  'courses',
  'email',
  'id',
  'name',
  'photo',
  'position',
  'profile',
  'title',
];

const state: { staff: Staff[]; teachers: Map<number, string> } = {
  staff: [],
  teachers: new Map(),
};

// The names the current timetable gives its teachers. The staff cards only
// lose their timetable link without them, so a failure (already logged) is let
// go.
const reloadTeachers = async () => {
  try {
    await loadDirectusItems({
      collection: 'timetable_slots',
      fields: ['staff.staff', 'staff.teacher'],
      filter: { timetable: CURRENT_TIMETABLE },
      label: 'teachers',
      onLoaded: (data: StaffClass[]) => {
        state.teachers = new Map(
          data.flatMap((slot) =>
            slot.staff.map(({ staff, teacher }) => [staff, teacher] as const),
          ),
        );
      },
      schema: StaffClassSchema.array(),
    });
  } catch {
    // The last names read stay in use.
  }
};

const loadStaff = async () => {
  await loadDirectusItems({
    collection: 'staff',
    fields: STAFF_FIELDS,
    label: 'staff',
    onLoaded: (data: Staff[]) => {
      state.staff = data;
      clearTransformedProfessors();
    },
    schema: StaffSchema.array(),
  });
};

export const reloadStaff = async () => {
  await Promise.all([loadStaff(), reloadTeachers()]);
};

export const startPeriodicReload = () => {
  schedulePeriodicReload({
    label: 'staff',
    reload: reloadStaff,
  });
};

export const getStaff = (): Staff[] => state.staff;

// The staff member's page on the timetables site, when they teach in the
// current timetable.
export const getStaffTimetable = ({ id }: Staff) => {
  const teacher = state.teachers.get(id);

  return teacher === undefined
    ? undefined
    : getTimetableUrl('teacher', teacher);
};
