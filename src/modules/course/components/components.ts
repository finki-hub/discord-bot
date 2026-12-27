import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  type ContainerBuilder,
  heading,
  HeadingLevel,
  subtext,
  TextDisplayBuilder,
} from 'discord.js';

import {
  createCard,
  FACT_SEPARATOR,
  sectionDivider,
} from '@/common/components/card.js';
import {
  COURSE_SIMULATOR_URL,
  getCourseSiteUrl,
} from '@/common/utils/coursesSite.js';
import {
  componentTextLength,
  isButtonUrl,
  MAX_CARD_TEXT_LENGTH,
} from '@/common/utils/limits.js';
import { labels } from '@/translations/labels.js';

import type {
  ProgramAccreditation,
  ProgramAccreditations,
} from '../utils/details.js';

import {
  ACCREDITATION_YEARS,
  type AccreditationYear,
  STUDY_PROGRAMS,
} from '../constants.js';
import { type Course } from '../schemas/Course.js';
import {
  courseDisplayName,
  translateCourseName,
  translateCourseText,
} from '../utils/names.js';
import {
  extractParticipants,
  getRetiredStaff,
  linkStaff,
  listRetiredStaff,
  listStaff,
} from './utils.js';

// Discord allows 40 components in a message, nested ones included, so the
// lines of a section share one text display.
const addAccreditationSection = (
  containerBuilder: ContainerBuilder,
  year: AccreditationYear,
  {
    lines,
    status,
    subjectCode,
  }: {
    lines: string[];
    status?: string;
    subjectCode?: string | undefined;
  },
) => {
  const header = new TextDisplayBuilder().setContent(
    [
      heading(`${labels.accreditation} ${year}`, HeadingLevel.Three),
      ...(status === undefined ? [] : [status]),
    ].join('\n'),
  );

  if (subjectCode === undefined) {
    containerBuilder.addTextDisplayComponents(header);
  } else {
    containerBuilder.addSectionComponents((section) =>
      section
        .addTextDisplayComponents(header)
        .setButtonAccessory((button) =>
          button
            .setLabel(labels.subjectPage)
            .setURL(`https://finki.ukim.mk/subject/${subjectCode}`)
            .setStyle(ButtonStyle.Link),
        ),
    );
  }

  if (lines.length > 0) {
    containerBuilder.addTextDisplayComponents((textDisplay) =>
      textDisplay.setContent(lines.join('\n')),
    );
  }
};

// courses.json's dates are YYYY-MM-DD; the card shows them as DD.MM.YYYY.
const formatDate = (date: string) => date.split('-').toReversed().join('.');

const skopjeDate = new Intl.DateTimeFormat('en-CA', {
  day: '2-digit',
  month: '2-digit',
  timeZone: 'Europe/Skopje',
  year: 'numeric',
});

// Whether the course can be enrolled and passed in the accreditation:
// between its first and last day when courses.json gives them (judged
// today, so a card stays right between reloads), else by its flag.
export const availabilityLine = (
  course: Course,
  year: AccreditationYear,
  today: string = skopjeDate.format(Date.now()),
) => {
  const from = course[`${year}-available-from`];
  const until = course[`${year}-available-until`];
  let text: string;

  if (from === undefined || until === undefined) {
    text = course[`${year}-available`]
      ? `:white_check_mark: ${labels.active}`
      : `:x: ${labels.deactivated}`;
  } else if (today < from) {
    text = `:hourglass_flowing_sand: ${labels.activatesOn} ${formatDate(from)}`;
  } else if (today > until) {
    text = `:x: ${labels.deactivated}, ${labels.lastExam} ${formatDate(until)}`;
  } else {
    text = `:white_check_mark: ${labels.active}, ${labels.passableUntil} ${formatDate(until)}`;
  }

  return `**${labels.status}:** ${text}`;
};

const PROGRAM_SEMESTER_REGEX = /\(сем\. (?<semester>\d+)\)/u;

// The study programs where the course is mandatory and where it is
// elective, as "**Задолжителен на:** КН, ПИТ". A program that takes the
// course in another semester than its own says which.
export const programLines = (course: Course, year: AccreditationYear) => {
  const semester = course[`${year}-semester`];
  const mandatory: string[] = [];
  const elective: string[] = [];
  const programs = Object.entries(STUDY_PROGRAMS[year]);

  for (const [program, abbreviation] of programs) {
    const state = course[`${year}-state-${program}`];

    if (typeof state !== 'string') {
      continue;
    }

    const programSemester =
      PROGRAM_SEMESTER_REGEX.exec(state)?.groups?.['semester'];
    const text =
      programSemester === undefined || programSemester === semester
        ? abbreviation
        : `${abbreviation} (${labels.semesterShort} ${programSemester})`;

    if (state.startsWith('задолжителен')) {
      mandatory.push(text);
    } else if (state.startsWith('изборен')) {
      elective.push(text);
    }
  }

  return [
    ...(mandatory.length > 0
      ? [`**${labels.mandatoryFor}:** ${mandatory.join(', ')}`]
      : []),
    ...(elective.length > 0
      ? [`**${labels.electiveFor}:** ${elective.join(', ')}`]
      : []),
  ];
};

// An undergraduate course's accreditation, from courses.json: whether it is
// open, its name only when it differs from the card's, its short facts on
// one line, the programs that take it and its prerequisite.
const addCurriculumSection = (
  containerBuilder: ContainerBuilder,
  course: Course,
  year: AccreditationYear,
) => {
  const name = course[`${year}-name`];
  const code = course[`${year}-code`];
  const entries = [
    [labels.code, code],
    [labels.semester, course[`${year}-semester`]],
    [labels.credits, course[`${year}-credits`]],
    [labels.level, course[`${year}-level`]],
  ] as const;
  const facts: string[] = [];

  for (const [label, value] of entries) {
    if (value !== undefined) {
      facts.push(`**${label}:** ${value}`);
    }
  }

  const prerequisite = course[`${year}-prerequisite`];

  addAccreditationSection(containerBuilder, year, {
    lines: [
      ...(name === undefined ||
      name === course.name ||
      translateCourseName(name) === courseDisplayName(course)
        ? []
        : [`**${labels.name}:** ${translateCourseName(name)}`]),
      ...(facts.length > 0 ? [facts.join(FACT_SEPARATOR)] : []),
      ...programLines(course, year),
      ...(prerequisite === undefined
        ? []
        : [`**${labels.prerequisite}:** ${translateCourseText(prerequisite)}`]),
    ],
    status: availabilityLine(course, year),
    subjectCode: code,
  });
};

const listOrDash = (values: Array<number | string>) =>
  values.length > 0 ? values.join(', ') : '-';

// A master's or doctoral course's accreditation, from its study programs.
// Its codes have no reliable subject page, so it has no link.
const addProgramSection = (
  containerBuilder: ContainerBuilder,
  year: AccreditationYear,
  { codes, credits, semesters }: ProgramAccreditation,
) => {
  addAccreditationSection(containerBuilder, year, {
    lines: [
      [
        `**${labels.code}:** ${listOrDash(codes)}`,
        `**${labels.semester}:** ${listOrDash(semesters)}`,
        `**${labels.credits}:** ${listOrDash(credits)}`,
      ].join(FACT_SEPARATOR),
    ],
  });
};

const addUnavailableSection = (
  containerBuilder: ContainerBuilder,
  year: AccreditationYear,
) => {
  containerBuilder.addTextDisplayComponents((textDisplay) =>
    textDisplay.setContent(
      `**${labels.accreditation} ${year}:** :x: ${labels.notAvailable}`,
    ),
  );
};

// A course is in an accreditation when courses.json gives its entry there,
// whether or not it can still be enrolled.
const isInAccreditation = (course: Course, year: AccreditationYear) =>
  course[`${year}-name`] !== undefined ||
  course[`${year}-code`] !== undefined ||
  course[`${year}-available`];

const isGraduateCourse = (course: Course) =>
  course['cycle'] === 'second' || course['cycle'] === 'third';

// An undergraduate course's accreditations come from courses.json; a
// master's or doctoral course's from its study programs in Directus, which
// leave the sections out when they did not come back.
const addAccreditationSections = (
  containerBuilder: ContainerBuilder,
  course: Course,
  programs: ProgramAccreditations | undefined,
) => {
  const graduate = isGraduateCourse(course);

  if (graduate && programs === undefined) {
    return;
  }

  for (const year of ACCREDITATION_YEARS) {
    containerBuilder.addSeparatorComponents(sectionDivider());

    const program = programs?.[year];

    if (graduate && program !== undefined) {
      addProgramSection(containerBuilder, year, program);
    } else if (!graduate && isInAccreditation(course, year)) {
      addCurriculumSection(containerBuilder, course, year);
    } else {
      addUnavailableSection(containerBuilder, year);
    }
  }
};

// A course without a cycle is an undergraduate one.
const cycleLabel = (cycle: unknown) => {
  switch (cycle) {
    case 'second':
      return labels.secondCycle;
    case 'third':
      return labels.thirdCycle;
    default:
      return labels.firstCycle;
  }
};

// The most courses "Предуслов за" names before "+N".
const UNLOCKS_SHOWN = 15;

// What the card shows beside courses.json: the course's channels on this
// server (as mentions), the courses whose prerequisites name it, and a
// master's or doctoral course's accreditations.
export type CourseExtras = {
  accreditations?: ProgramAccreditations | undefined;
  channels?: string[];
  unlocks?: string[];
};

const unlocksText = (unlocks: string[]) => {
  const shown = unlocks.slice(0, UNLOCKS_SHOWN).join(', ');
  const rest = unlocks.length - UNLOCKS_SHOWN;

  return rest > 0 ? `${shown} (+${rest})` : shown;
};

type StaffText = {
  active: (names: string[]) => string[];
  retired: (...nameGroups: string[][]) => string[];
};

const linkedStaff: StaffText = { active: linkStaff, retired: getRetiredStaff };
const plainStaff: StaffText = { active: listStaff, retired: listRetiredStaff };

// A group of the staff, its names in chunks that each fit a text display. An
// empty group is left out: it only says that no names are known.
const addStaffGroup = (
  containerBuilder: ContainerBuilder,
  label: string,
  [first, ...more]: string[],
) => {
  if (first === undefined) {
    return;
  }

  for (const content of [`**${label}**\n${first}`, ...more]) {
    containerBuilder.addTextDisplayComponents((textDisplay) =>
      textDisplay.setContent(content),
    );
  }
};

// The latest years of enrolment the card shows, and how many share a line.
const ENROLMENT_YEARS_SHOWN = 6;
const ENROLMENT_YEARS_PER_LINE = 3;

const addEnrolment = (containerBuilder: ContainerBuilder, course: Course) => {
  const participants = extractParticipants(course);

  if (participants.length === 0) {
    return;
  }

  const years = participants
    .slice(0, ENROLMENT_YEARS_SHOWN)
    .map(({ count, year }) => `**${year}:** ${count}`);
  const lines: string[] = [
    heading(labels.enrolledStudents, HeadingLevel.Three),
  ];

  for (let i = 0; i < years.length; i += ENROLMENT_YEARS_PER_LINE) {
    lines.push(
      years.slice(i, i + ENROLMENT_YEARS_PER_LINE).join(FACT_SEPARATOR),
    );
  }

  if (participants.length > ENROLMENT_YEARS_SHOWN) {
    lines.push(subtext(labels.latestYears));
  }

  containerBuilder
    .addSeparatorComponents(sectionDivider())
    .addTextDisplayComponents((textDisplay) =>
      textDisplay.setContent(lines.join('\n')),
    );
};

// The site finds a course by its code in one of these, or else by its name.
const SITE_CODES = ['2023-code', '2018-code', '2013-code'] as const;

const courseSiteUrl = (course: Course) => {
  const code = SITE_CODES.map((key) => course[key]).find(
    (value) => typeof value === 'string' && value.length > 0,
  );

  return getCourseSiteUrl(typeof code === 'string' ? code : course.name, {
    master: course['cycle'] === 'second',
  });
};

// The course on the courses site, and the site's enrolment simulator for a
// bachelor's course. The site has no doctoral courses.
const addSiteLinks = (containerBuilder: ContainerBuilder, course: Course) => {
  if (course['cycle'] === 'third') {
    return;
  }

  const links = [
    { label: labels.openOnSite, url: courseSiteUrl(course) },
    ...(isGraduateCourse(course)
      ? []
      : [{ label: labels.whatToEnrol, url: COURSE_SIMULATOR_URL }]),
  ].filter(({ url }) => isButtonUrl(url));

  if (links.length === 0) {
    return;
  }

  containerBuilder
    .addSeparatorComponents(sectionDivider())
    .addActionRowComponents(
      new ActionRowBuilder<ButtonBuilder>().addComponents(
        links.map(({ label, url }) =>
          new ButtonBuilder()
            .setLabel(label)
            .setURL(url)
            .setStyle(ButtonStyle.Link),
        ),
      ),
    );
};

const buildCourseCard = (
  course: Course,
  extras: CourseExtras,
  staff: StaffText,
) => {
  const containerBuilder = createCard();

  // The course's name in the other language and the abbreviation, when
  // courses.json gives them, go under the name in small text.
  const title = courseDisplayName(course);
  const subtitle = [
    title === course.name ? course['name-en'] : course.name,
    course['abbreviation'],
  ]
    .filter((text) => typeof text === 'string' && text.length > 0)
    .join(FACT_SEPARATOR);

  containerBuilder.addTextDisplayComponents((textDisplay) =>
    textDisplay.setContent(
      [
        heading(title, HeadingLevel.Two),
        ...(subtitle.length > 0 ? [subtext(subtitle)] : []),
      ].join('\n'),
    ),
  );

  const channels =
    extras.channels && extras.channels.length > 0
      ? [`**${labels.channel}:** ${extras.channels.join(' ')}`]
      : [];

  containerBuilder.addTextDisplayComponents((textDisplay) =>
    textDisplay.setContent(
      [`**${labels.cycle}:** ${cycleLabel(course['cycle'])}`, ...channels].join(
        '\n',
      ),
    ),
  );

  addAccreditationSections(containerBuilder, course, extras.accreditations);

  if (extras.unlocks && extras.unlocks.length > 0) {
    const unlocks = unlocksText(extras.unlocks);

    containerBuilder
      .addSeparatorComponents(sectionDivider())
      .addTextDisplayComponents((textDisplay) =>
        textDisplay.setContent(
          `${heading(labels.prerequisiteFor, HeadingLevel.Three)}\n${unlocks}`,
        ),
      );
  }

  containerBuilder
    .addSeparatorComponents(sectionDivider())
    .addTextDisplayComponents((textDisplay) =>
      textDisplay.setContent(heading(labels.staff, HeadingLevel.Three)),
    );

  if (course.professors.length + course.assistants.length === 0) {
    containerBuilder.addTextDisplayComponents((textDisplay) =>
      textDisplay.setContent(labels.noStaffData),
    );
  }

  addStaffGroup(
    containerBuilder,
    labels.professors,
    staff.active(course.professors),
  );
  addStaffGroup(
    containerBuilder,
    labels.assistants,
    staff.active(course.assistants),
  );
  addStaffGroup(
    containerBuilder,
    labels.retiredPlural,
    staff.retired(course.professors, course.assistants),
  );

  addEnrolment(containerBuilder, course);
  addSiteLinks(containerBuilder, course);

  return containerBuilder;
};

// Discord caps a message's text at 4,000 characters. The staff's profile
// links take most of a long card, so it drops them before anything else.
export const getCourseComponent = (
  course: Course,
  extras: CourseExtras = {},
) => {
  const card = buildCourseCard(course, extras, linkedStaff);

  return componentTextLength(card.toJSON()) <= MAX_CARD_TEXT_LENGTH
    ? card
    : buildCourseCard(course, extras, plainStaff);
};
