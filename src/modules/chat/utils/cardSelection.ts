// Picks the cards worth showing under an answer from the `widget` events the
// chat API streams, with the same rules as the web chat: a card only for what
// the answer (or, for people and courses, the question) names.

import { z } from 'zod';

const WEEKDAYS = [
  'Понеделник',
  'Вторник',
  'Среда',
  'Четврток',
  'Петок',
  'Сабота',
  'Недела',
] as const;

const DATE = z.string().regex(/^\d{4}-\d{2}-\d{2}$/u);
const TIME = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/u);
const FINKI_LINK = z.url({
  hostname: /^(?:.+\.)?finki\.ukim\.mk$/u,
  protocol: /^https?$/u,
});
const FINKI_URL = FINKI_LINK.optional().catch(undefined);
const TEXT = z.string().trim().min(1).optional().catch(undefined);
const NAMES = z.array(z.string()).optional().catch(undefined);

// A list keeps the entries that check out, so one bad entry does not drop the
// whole card.
const entries = <T extends z.ZodType>(entry: T) =>
  z.array(z.unknown()).transform((list) =>
    list.flatMap((item) => {
      const parsed = entry.safeParse(item);
      return parsed.success ? [parsed.data] : [];
    }),
  );

const AnnouncementsSchema = z.object({
  board: z.string(),
  items: entries(
    z.object({
      excerpt: TEXT,
      id: z.number(),
      published: DATE.optional().catch(undefined),
      title: z.string().trim().min(1),
      url: FINKI_LINK,
    }),
  ),
  type: z.literal('announcements'),
});

const SlotSchema = z.object({
  date: DATE,
  day: z.enum(WEEKDAYS),
  ends: TIME,
  place: TEXT,
  starts: TIME,
});

const ConsultationsSchema = z.object({
  name: z.string().trim().min(1),
  slots: entries(SlotSchema),
  type: z.literal('consultations'),
});

const StaffSchema = z.object({
  email: z
    .string()
    .regex(/^[\w.-]+@finki\.ukim\.mk$/u)
    .optional()
    .catch(undefined),
  institute: TEXT,
  name: z.string().trim().min(1),
  office: TEXT,
  photo: FINKI_URL,
  position: TEXT,
  profile: FINKI_URL,
  title: TEXT,
  type: z.literal('staff'),
});

const RoomSchema = z.object({
  booking: FINKI_URL,
  building: TEXT,
  capacity: z.number().int().positive().optional().catch(undefined),
  directions: TEXT,
  floor: TEXT,
  kind: TEXT,
  name: z.string().trim().min(1),
});

const RoomsSchema = z.object({
  rooms: entries(RoomSchema),
  type: z.literal('rooms'),
});

const SemesterSchema = z.object({
  end: DATE,
  enrollmentEnd: DATE.optional().catch(undefined),
  enrollmentStart: DATE.optional().catch(undefined),
  kind: z.enum(['SUMMER', 'WINTER']),
  start: DATE,
  year: z.string().trim().min(1),
});

const SemestersSchema = z.object({
  semesters: entries(SemesterSchema),
  type: z.literal('semester'),
});

// A channel on the FINKI Hub server, as its ID.
const DISCORD_CHANNEL_REGEX =
  /^https:\/\/discord\.com\/channels\/810997107376914444\/(?<id>\d{17,20})$/u;
const CHANNEL_ID = z
  .string()
  .transform((url) => DISCORD_CHANNEL_REGEX.exec(url)?.groups?.['id'])
  .optional()
  .catch(undefined);

const CourseChannelsSchema = z.object({
  chat: CHANNEL_ID,
  materials: CHANNEL_ID,
  role: z.string().trim().min(1),
});

const CourseSchema = z.object({
  abbreviation: TEXT,
  accreditation: TEXT,
  assistants: NAMES,
  code: TEXT,
  credits: z.number().positive().optional().catch(undefined),
  discord: entries(CourseChannelsSchema).optional().catch(undefined),
  elective: NAMES,
  mandatory: NAMES,
  name: z.string().trim().min(1),
  nameEn: TEXT,
  prerequisites: TEXT,
  professors: NAMES,
  semester: z.number().int().min(1).max(10).optional().catch(undefined),
  type: z.literal('course'),
});

const WeekSchema = z.object({
  exercise: TEXT,
  lecture: TEXT,
  week: z.number().int().positive(),
});

const CourseTopicsSchema = z.object({
  code: z.string(),
  type: z.literal('courseTopics'),
  weeks: entries(WeekSchema),
});

const WidgetSchema = z.discriminatedUnion('type', [
  AnnouncementsSchema,
  ConsultationsSchema,
  CourseSchema,
  CourseTopicsSchema,
  RoomsSchema,
  SemestersSchema,
  StaffSchema,
]);

export type AnnouncementCard = z.infer<
  typeof AnnouncementsSchema
>['items'][number] & { board: string };
export type ConsultationSlot = z.infer<typeof SlotSchema>;
export type Course = z.infer<typeof CourseSchema> & {
  topics?: Array<z.infer<typeof WeekSchema>>;
};
export type Person = {
  name: string;
  slots: ConsultationSlot[];
  staff?: z.infer<typeof StaffSchema>;
};
export type Room = z.infer<typeof RoomSchema>;
export type Semester = z.infer<typeof SemesterSchema>;
type Widget = z.infer<typeof WidgetSchema>;

// Timetables are left out: the Discord answer already lists the whole timetable.
export const parseWidgets = (values: readonly unknown[]): Widget[] =>
  values.flatMap((value) => {
    const parsed = WidgetSchema.safeParse(value);
    return parsed.success ? [parsed.data] : [];
  });

const WORD_CHAR = /[\p{Letter}\p{Number}]/u;

const boundedIndex = (
  haystack: string,
  needle: string,
  boundaryBefore: boolean,
): number => {
  if (needle === '') {
    return -1;
  }

  for (
    let index = haystack.indexOf(needle);
    index !== -1;
    index = haystack.indexOf(needle, index + 1)
  ) {
    const before = haystack.charAt(index - 1);
    const after = haystack.charAt(index + needle.length);

    if (
      (!boundaryBefore || !WORD_CHAR.test(before)) &&
      !WORD_CHAR.test(after)
    ) {
      return index;
    }
  }

  return -1;
};

// The first place the text has the needle as a whole word, ignoring case, so
// room "203" is not found inside "1203".
export const wordIndex = (text: string, needle: string): number =>
  boundedIndex(
    text.toLocaleLowerCase('mk'),
    needle.toLocaleLowerCase('mk'),
    true,
  );

// Abbreviations match only as written, since "МУ" is also the word "му".
const exactIndex = (text: string, needle: string | undefined): number =>
  needle === undefined ? -1 : boundedIndex(text, needle, true);

const firstOf = (indexes: number[]): number => {
  const found = indexes.filter((index) => index !== -1);
  return found.length > 0 ? Math.min(...found) : -1;
};

// The answer first, then the question, which comes after the whole answer.
const answerOrQuestion = (
  find: (text: string) => number,
  answer: string,
  question: string,
): number => {
  const inAnswer = find(answer);
  if (inAnswer !== -1) {
    return inAnswer;
  }

  const inQuestion = find(question);
  return inQuestion === -1 ? -1 : answer.length + inQuestion;
};

const byIndex = <T>(found: Iterable<{ index: number; item: T }>, max: number) =>
  [...found]
    .toSorted((a, b) => a.index - b.index)
    .slice(0, max)
    .map(({ item }) => item);

// Only the announcements the answer links or names: the agent checks the boards
// on most questions, and a card for each would bury the answer. A `?p=` id is
// matched only when no digit follows it.
export const selectAnnouncements = (
  widgets: readonly Widget[],
  answer: string,
): AnnouncementCard[] => {
  const found = new Map<string, { index: number; item: AnnouncementCard }>();

  for (const widget of widgets) {
    if (widget.type !== 'announcements') {
      continue;
    }

    for (const item of widget.items) {
      const index = firstOf(
        [item.url, `?p=${String(item.id)}`, item.title].map((needle) =>
          boundedIndex(answer, needle, false),
        ),
      );

      if (index !== -1 && !found.has(item.url)) {
        found.set(item.url, { index, item: { ...item, board: widget.board } });
      }
    }
  }

  return byIndex(found.values(), 4);
};

const WHITESPACE = /\s+/u;

const nameKey = (name: string): string =>
  name.toLocaleLowerCase('mk').split(WHITESPACE).filter(Boolean).join(' ');

// Every word after the first name, so a double surname is found by either part.
const surnamesOf = (name: string): string[] =>
  nameKey(name)
    .split(' ')
    .slice(1)
    .filter((surname) => surname.length >= 3);

const LATIN: Readonly<Record<string, string>> = {
  ć: 'kj',
  č: 'ch',
  đ: 'gj',
  ǵ: 'gj',
  ḱ: 'kj',
  š: 'sh',
  ž: 'zh',
  а: 'a',
  б: 'b',
  в: 'v',
  г: 'g',
  ѓ: 'gj',
  д: 'd',
  е: 'e',
  ж: 'zh',
  з: 'z',
  ѕ: 'dz',
  и: 'i',
  ј: 'j',
  к: 'k',
  ќ: 'kj',
  л: 'l',
  љ: 'lj',
  м: 'm',
  н: 'n',
  њ: 'nj',
  о: 'o',
  п: 'p',
  р: 'r',
  с: 's',
  т: 't',
  у: 'u',
  ф: 'f',
  х: 'h',
  ц: 'c',
  ч: 'ch',
  џ: 'dzh',
  ш: 'sh',
};

// Macedonian Cyrillic in the plain Latin spelling of "Joksimoski".
const toLatin = (value: string): string =>
  Array.from(value.toLocaleLowerCase('mk'), (char) => LATIN[char] ?? char).join(
    '',
  );

const nameIndex = (
  text: string,
  name: string,
  shared: ReadonlySet<string>,
): number => {
  const full = wordIndex(text, name);
  return full === -1
    ? firstOf(
        surnamesOf(name)
          .filter((surname) => !shared.has(surname))
          .map((surname) => wordIndex(text, surname)),
      )
    : full;
};

// The text names the person in full, or by a surname no other looked-up person
// shares, in Cyrillic or Latin.
const personIndex = (
  text: string,
  name: string,
  shared: ReadonlySet<string>,
): number => {
  const cyrillic = nameIndex(text, name, shared);
  return cyrillic === -1
    ? nameIndex(toLatin(text), toLatin(name), new Set([...shared].map(toLatin)))
    : cyrillic;
};

const slotKey = (slot: ConsultationSlot) =>
  `${slot.date}|${slot.starts}|${slot.place ?? ''}`;

const mergeSlots = (
  first: readonly ConsultationSlot[],
  second: readonly ConsultationSlot[],
): ConsultationSlot[] =>
  [...new Map([...first, ...second].map((slot) => [slotKey(slot), slot]))]
    .map(([, slot]) => slot)
    // ISO dates and HH:MM times sort as plain strings.
    .toSorted((a, b) => {
      const left = `${a.date}T${a.starts}`;
      const right = `${b.date}T${b.starts}`;
      return Number(left > right) - Number(left < right);
    });

// Contact details and the consultations that have not ended yet, joined by name.
const collectPeople = (
  widgets: readonly Widget[],
  now: string,
): Map<string, Person> => {
  const people = new Map<string, Person>();

  for (const widget of widgets) {
    if (widget.type !== 'staff' && widget.type !== 'consultations') {
      continue;
    }

    const key = nameKey(widget.name);
    const person = people.get(key) ?? { name: widget.name, slots: [] };

    if (widget.type === 'staff') {
      people.set(key, { ...person, name: widget.name, staff: widget });
      continue;
    }

    const upcoming = widget.slots.filter(
      (slot) => `${slot.date}T${slot.ends}` > now,
    );
    if (upcoming.length > 0) {
      people.set(key, { ...person, slots: mergeSlots(person.slots, upcoming) });
    }
  }

  return people;
};

const sharedSurnames = (people: Iterable<Person>): Set<string> => {
  const counts = new Map<string, number>();

  for (const person of people) {
    const surnames = new Set(surnamesOf(person.name));

    for (const surname of surnames) {
      counts.set(surname, (counts.get(surname) ?? 0) + 1);
    }
  }

  return new Set(
    [...counts].filter(([, count]) => count > 1).map(([surname]) => surname),
  );
};

export type CardContext = {
  answer: string;
  // YYYY-MM-DDTHH:MM in Skopje; consultations that ended before it are left out.
  now: string;
  question: string;
};

// Answers often leave out the name the student asked about ("Консултациите се
// во вторник"), so the question counts too, after anyone the answer names.
export const selectPeople = (
  widgets: readonly Widget[],
  { answer, now, question }: CardContext,
): Person[] => {
  const people = collectPeople(widgets, now);
  const shared = sharedSurnames(people.values());
  const found: Array<{ index: number; item: Person }> = [];

  for (const person of people.values()) {
    if (person.staff === undefined && person.slots.length === 0) {
      continue;
    }

    const index = answerOrQuestion(
      (text) => personIndex(text, person.name, shared),
      answer,
      question,
    );
    if (index !== -1) {
      found.push({ index, item: person });
    }
  }

  return byIndex(found, 2);
};

export const selectRooms = (
  widgets: readonly Widget[],
  answer: string,
): Room[] => {
  const found = new Map<string, { index: number; item: Room }>();

  for (const widget of widgets) {
    if (widget.type !== 'rooms') {
      continue;
    }

    for (const room of widget.rooms) {
      const key = room.name.toLocaleLowerCase('mk');
      const index = wordIndex(answer, room.name);

      if (index !== -1 && !found.has(key)) {
        found.set(key, { index, item: room });
      }
    }
  }

  return byIndex(found.values(), 3);
};

const MONTHS = [
  'јануари',
  'февруари',
  'март',
  'април',
  'мај',
  'јуни',
  'јули',
  'август',
  'септември',
  'октомври',
  'ноември',
  'декември',
] as const;

const NUMERIC_DATE = /(?<!\d)(?<day>\d{1,2})\.\s?(?<month>\d{1,2})\./gu;
const WRITTEN_DATE =
  /(?<!\d)(?<day>\d{1,2})\.?\s+(?<name>јануари|февруари|март|април|мај|јуни|јули|август|септември|октомври|ноември|декември)/giu;

// Every day and month the answer writes as 15.1.2027, 15.01. or 15 јануари.
const answerDays = (answer: string): Set<string> => {
  const days = new Set<string>();

  for (const { groups } of answer.matchAll(NUMERIC_DATE)) {
    days.add(`${Number(groups?.['day'])}.${Number(groups?.['month'])}`);
  }

  for (const { groups } of answer.matchAll(WRITTEN_DATE)) {
    const name = (groups?.['name'] ?? '').toLocaleLowerCase('mk');
    const month = MONTHS.findIndex((candidate) => candidate === name);
    days.add(`${Number(groups?.['day'])}.${month + 1}`);
  }

  return days;
};

const SEMESTER_WORD = /семест|semest/iu;
const WINTER_WORD = /зимск|zimsk|winter/iu;
const SUMMER_WORD = /летн|letn|summer/iu;

// The semesters a question asks about by name, as in "Кога завршува зимскиот
// семестар?", where the answer may give a different milestone's date.
const askedAbout = (semester: Semester, question: string): boolean => {
  if (!SEMESTER_WORD.test(question)) {
    return false;
  }

  const winter = WINTER_WORD.test(question);
  const summer = SUMMER_WORD.test(question);

  return winter === summer || (semester.kind === 'WINTER' ? winter : summer);
};

// A semester card only when the answer talks about its dates or the question
// asks about it; the agent checks the calendar for many date questions that
// have nothing to do with the semester.
export const selectSemesters = (
  widgets: readonly Widget[],
  { answer, question }: Pick<CardContext, 'answer' | 'question'>,
): Semester[] => {
  const found = new Map<string, Semester>();
  const days = answerDays(answer);

  for (const widget of widgets) {
    if (widget.type !== 'semester') {
      continue;
    }

    for (const semester of widget.semesters) {
      const mentioned = [
        semester.start,
        semester.end,
        semester.enrollmentStart,
        semester.enrollmentEnd,
      ].some((isoDate) => {
        if (isoDate === undefined) {
          return false;
        }

        const [, month = 0, day = 0] = isoDate.split('-').map(Number);
        return answer.includes(isoDate) || days.has(`${day}.${month}`);
      });

      if (mentioned || askedAbout(semester, question)) {
        found.set(`${semester.year}-${semester.kind}`, semester);
      }
    }
  }

  return found.values().toArray();
};

// The courses the answer (or, failing that, the question) names, each with its
// weekly topics when they were looked up too.
export const selectCourses = (
  widgets: readonly Widget[],
  { answer, question }: Pick<CardContext, 'answer' | 'question'>,
): Course[] => {
  const topics = new Map<string, Course['topics']>();
  const courses = new Map<string, Course>();

  for (const widget of widgets) {
    if (widget.type === 'courseTopics') {
      topics.set(widget.code, widget.weeks);
    } else if (widget.type === 'course') {
      // A later lookup of the same course has the most fields.
      const key = widget.name.toLocaleLowerCase('mk');
      courses.set(key, { ...courses.get(key), ...widget });
    }
  }

  const found: Array<{ index: number; item: Course }> = [];

  for (const course of courses.values()) {
    const index = answerOrQuestion(
      (text) =>
        firstOf([
          wordIndex(text, course.name),
          exactIndex(text, course.abbreviation),
          exactIndex(text, course.code),
        ]),
      answer,
      question,
    );
    const weeks =
      course.code === undefined ? undefined : topics.get(course.code);

    if (index !== -1) {
      found.push({
        index,
        item: weeks === undefined ? course : { ...course, topics: weeks },
      });
    }
  }

  return byIndex(found, 2);
};
