import { expect, test, vi } from 'vitest';

import { CourseSchema } from '@/modules/course/schemas/Course.js';
import { getCoursesTaughtBy } from '@/modules/course/utils/taught.js';
import { getStaffComponent } from '@/modules/staff/components/components.js';
import { type Staff } from '@/modules/staff/schemas/Staff.js';

const course = (name: string, fields: Record<string, string>) =>
  CourseSchema.parse({
    '2018-available': 'FALSE',
    '2023-available': 'TRUE',
    name,
    ...fields,
  });

vi.mock('@/modules/course/utils/data.js', () => ({
  getCourses: () => [
    course('Мал', { '2026/2027': '5', professors: 'Ана Анева' }),
    course('Голем', { '2026/2027': '500', assistants: 'Ана Анева' }),
    course('Стар', { '2023-available': 'FALSE', professors: 'Ана Анева' }),
    course('Туѓ', { professors: 'Бојан Боев' }),
  ],
}));

test('finds the active courses somebody teaches, the biggest first', () => {
  expect(getCoursesTaughtBy('Ана Анева')).toStrictEqual(['Голем', 'Мал']);
});

test('names at most 10 of them on the staff card', () => {
  const staff = { active: true, name: 'Ана', position: '', title: '' } as Staff;
  const textOf = (count: number) =>
    JSON.stringify(
      getStaffComponent(staff, {
        courses: Array.from({ length: count }, (_, index) => `П${index + 1}`),
      }).toJSON(),
    );

  expect(textOf(0)).not.toContain('Предмети');
  expect(textOf(2)).toContain('**Предмети:** П1, П2"');
  expect(textOf(12)).toContain('П9, П10 (+2)');
});
