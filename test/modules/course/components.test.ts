import { beforeEach, describe, expect, test, vi } from 'vitest';

import type { Staff } from '@/modules/staff/schemas/Staff.js';

import {
  availabilityLine,
  getCourseComponent,
  programLines,
} from '@/modules/course/components/components.js';
import { extractParticipants } from '@/modules/course/components/utils.js';
import { CourseSchema } from '@/modules/course/schemas/Course.js';
import { labels } from '@/translations/labels.js';

const { staff } = vi.hoisted(() => ({ staff: vi.fn<() => Staff[]>() }));

vi.mock('@/modules/staff/utils/data.js', () => ({ getStaff: staff }));

beforeEach(() => {
  staff.mockReturnValue([]);
});

const courseOf = (extra: Record<string, string>) =>
  CourseSchema.parse({
    '2018-available': 'FALSE',
    '2023-available': 'FALSE',
    name: 'Data Science',
    professors: 'Димитар Трајанов',
    ...extra,
  });

const textOf = (
  course: ReturnType<typeof courseOf>,
  extras: Parameters<typeof getCourseComponent>[1] = {},
) => JSON.stringify(getCourseComponent(course, extras).toJSON());

const enrolmentYears = (count: number) =>
  Object.fromEntries(
    Array.from({ length: count }, (_, index) => [
      `${2_026 - index}/${2_027 - index}`,
      '10',
    ]),
  );

describe('the course card', () => {
  test("shows a master's course's accreditations from its study programs", () => {
    const text = textOf(courseOf({ cycle: 'second' }), {
      accreditations: {
        '2023': { codes: ['DS004'], credits: [6], semesters: [1, 3] },
      },
    });

    expect(text).toContain(`**${labels.cycle}:** ${labels.secondCycle}`);
    expect(text).toContain(`${labels.accreditation} 2023`);
    expect(text).toContain(`**${labels.code}:** DS004`);
    expect(text).toContain(`**${labels.semester}:** 1, 3`);
    expect(text).toContain(`**${labels.credits}:** 6`);
    expect(text).toContain(`${labels.accreditation} 2018`);
    expect(text).toContain(labels.notAvailable);
    expect(text).not.toContain('finki.ukim.mk/subject');
  });

  test("leaves a graduate course's accreditations out when they did not come back", () => {
    const text = textOf(courseOf({ cycle: 'third' }));

    expect(text).toContain(`**${labels.cycle}:** ${labels.thirdCycle}`);
    expect(text).not.toContain(labels.accreditation);
  });

  test('shows an undergraduate course by its accreditations', () => {
    for (const extra of [{}, { cycle: 'first' }]) {
      const text = textOf(
        courseOf({
          ...extra,
          '2023-available': 'TRUE',
          '2023-code': 'F23L3W055',
          '2023-credits': '6',
        }),
      );

      expect(text).toContain(`**${labels.cycle}:** ${labels.firstCycle}`);
      expect(text).toContain(`${labels.accreditation} 2023`);
      expect(text).toContain(`**${labels.credits}:** 6`);
      expect(text).toContain('finki.ukim.mk/subject/F23L3W055');
    }
  });

  test('shows a closed accreditation entry with its details, not as missing', () => {
    const text = textOf(
      courseOf({
        '2018-available-from': '2018-10-01',
        '2018-available-until': '2026-09-30',
        '2018-code': 'F18L1W001',
        '2018-name': 'Data Science',
        '2018-semester': '1',
      }),
    );

    expect(text).toContain(`**${labels.code}:** F18L1W001`);
    expect(text).toContain(
      `${labels.deactivated}, ${labels.lastExam} 30.09.2026`,
    );
  });

  test.each([
    ['2018-09-30', `:hourglass_flowing_sand: ${labels.activatesOn} 01.10.2018`],
    [
      '2018-10-01',
      `:white_check_mark: ${labels.active}, ${labels.passableUntil} 31.01.2027`,
    ],
    [
      '2027-01-31',
      `:white_check_mark: ${labels.active}, ${labels.passableUntil} 31.01.2027`,
    ],
    ['2027-02-01', `:x: ${labels.deactivated}, ${labels.lastExam} 31.01.2027`],
  ])('on %s shows the accreditation as %s', (today, status) => {
    const course = courseOf({
      '2018-available': 'TRUE',
      '2018-available-from': '2018-10-01',
      '2018-available-until': '2027-01-31',
    });

    expect(availabilityLine(course, '2018', today)).toBe(
      `**${labels.status}:** ${status}`,
    );
  });

  test('lists the programs that take the course, with a differing semester', () => {
    const course = courseOf({
      '2018-semester': '1',
      '2018-state-imb': 'нема',
      '2018-state-kn': 'изборен',
      '2018-state-pit': 'задолжителен (сем. 1)',
      '2018-state-siis': 'задолжителен (сем. 2)',
    });

    expect(programLines(course, '2018')).toEqual([
      `**${labels.mandatoryFor}:** ПИТ, СИИС (сем. 2)`,
      `**${labels.electiveFor}:** КН`,
    ]);
    expect(programLines(course, '2023')).toEqual([]);
  });

  test('shows the facts on one line, a different name and the status beside the heading', () => {
    const lines = JSON.parse(
      textOf(
        courseOf({
          '2023-available': 'TRUE',
          '2023-code': 'F23L3W055',
          '2023-credits': '6',
          '2023-name': 'Наука за податоци',
          '2023-semester': '5',
        }),
      ),
    ) as {
      components: Array<{
        components?: Array<{ content?: string }>;
        content?: string;
      }>;
    };
    const section = lines.components
      .map(({ content = '' }) => content)
      .find((content) => content.includes('F23L3W055'))
      ?.split('\n');

    expect(section).toEqual([
      `**${labels.name}:** Наука за податоци`,
      `**${labels.code}:** F23L3W055  •  **${labels.semester}:** 5  •  **${labels.credits}:** 6`,
    ]);
    expect(
      lines.components.flatMap(({ components = [] }) =>
        components.map(({ content }) => content),
      ),
    ).toContain(
      `### ${labels.accreditation} 2023\n**${labels.status}:** :white_check_mark: ${labels.active}`,
    );
  });

  test('leaves out the years before the course had students', () => {
    const course = courseOf({
      '2010/2011': '0',
      '2011/2012': '5',
      '2012/2013': '0',
      '2013/2014': '7',
    });

    expect(extractParticipants(course).map(({ year }) => year)).toEqual([
      '2013/2014',
      '2012/2013',
      '2011/2012',
    ]);
  });

  test('lists the six latest years of enrolment and says so', () => {
    const long = textOf(courseOf(enrolmentYears(7)));

    expect(long).toContain('2021/2022');
    expect(long).not.toContain('2020/2021');
    expect(long).toContain(labels.latestYears);
    expect(textOf(courseOf(enrolmentYears(6)))).not.toContain(
      labels.latestYears,
    );
  });

  test('falls back to the flag without dates', () => {
    expect(
      availabilityLine(courseOf({ '2023-available': 'TRUE' }), '2023'),
    ).toBe(`**${labels.status}:** :white_check_mark: ${labels.active}`);
  });

  test('says once that the staff is unknown', () => {
    // courses.json leaves the professors out when none are known.
    const course = CourseSchema.parse({
      '2018-available': 'FALSE',
      '2023-available': 'FALSE',
      name: 'Data Science',
    });
    const text = textOf(course);

    expect(course.professors).toEqual([]);
    expect(text).toContain(labels.noStaffData);
    expect(text).not.toContain(labels.professors);
    expect(text).not.toContain(labels.assistants);
  });

  test('leaves out a group of the staff without names', () => {
    const text = textOf(courseOf({}));

    expect(text).toContain(`**${labels.professors}**`);
    expect(text).not.toContain(labels.assistants);
    expect(text).not.toContain(labels.retiredPlural);
    expect(text).not.toContain(labels.noStaffData);
  });

  test('shows only the inactive staff when nobody else is left', () => {
    staff.mockReturnValue([
      { active: false, name: 'Димитар Трајанов' } as Staff,
    ]);
    const text = textOf(courseOf({}));

    expect(text).toContain(`**${labels.retiredPlural}**`);
    expect(text).not.toContain(labels.professors);
    expect(text).not.toContain(labels.noStaffData);
  });

  test("links a bachelor's course's page and the simulator on the courses site", () => {
    const text = textOf(
      courseOf({ '2018-code': 'F18L3W055', '2023-code': 'F23L3W055' }),
    );

    expect(text).toContain('https://courses.finki-hub.com/?course=F23L3W055"');
    expect(text).toContain('https://courses.finki-hub.com/?page=simulator');
  });

  test("links a master's course by its name, without the simulator", () => {
    const text = textOf(courseOf({ cycle: 'second' }));

    expect(text).toContain(
      'https://courses.finki-hub.com/?cycle=master&course=Data%20Science',
    );
    expect(text).not.toContain(labels.whatToEnrol);
  });

  test.each([
    ['a doctoral course', { cycle: 'third' }],
    ['a link over 512 characters', { cycle: 'second', name: 'Ж'.repeat(90) }],
  ])('leaves the site out for %s', (_, extra) => {
    expect(textOf(courseOf(extra))).not.toContain('courses.finki-hub.com');
  });

  test('stays within the 40 components Discord allows', () => {
    const accredited = Object.fromEntries(
      ['2018', '2023'].flatMap((year) => [
        [`${year}-available`, 'TRUE'],
        [`${year}-available-from`, '2018-10-01'],
        [`${year}-available-until`, '2027-01-31'],
        [`${year}-name`, 'Бази на податоци'],
        [`${year}-code`, `F${year}L3W055`],
        [`${year}-level`, '3'],
        [`${year}-semester`, '5'],
        [`${year}-credits`, '6'],
        [`${year}-prerequisite`, 'Алгоритми и податочни структури'],
      ]),
    );
    const participants = Object.fromEntries(
      Array.from({ length: 12 }, (_, index) => [
        `${2_014 + index}/${2_015 + index}`,
        '100',
      ]),
    );
    const card = getCourseComponent(
      CourseSchema.parse({
        name: 'Бази на податоци',
        professors: 'Димитар Трајанов',
        ...accredited,
        ...participants,
      }),
      { channels: ['<#1>'], unlocks: ['Напредни бази на податоци'] },
    ).toJSON();
    const count = (component: unknown): number => {
      const { accessory, components = [] } = component as {
        accessory?: unknown;
        components?: unknown[];
      };

      return (
        (accessory === undefined ? 1 : 2) +
        components.reduce<number>((sum, c) => sum + count(c), 0)
      );
    };

    // One more for the line naming the user the card is for.
    expect(count(card) + 1).toBeLessThanOrEqual(40);
  });
});
