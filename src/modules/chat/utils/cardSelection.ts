// Picks the cards worth showing under an answer from the `widget` events the
// chat API streams, with the same rules as the web chat: a card only for what
// the answer (or, for people and courses, the question) names.

import { z } from 'zod';

import { meetingLink, readAt } from '@/common/utils/meetingLink.js';
import { feeNames } from '@/translations/locales/feeNames.js';

import { amountText } from './amountText.js';
import { answerDates, dayMentions } from './answerDates.js';
import { answerFacts } from './answerFacts.js';
import { wordPattern } from './wordPattern.js';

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
// A person's or room's classes on the timetables site.
const TIMETABLE_PAGE = z
  .string()
  .regex(
    /^https:\/\/timetables\.finki-hub\.com\/\?view=(?:classroom|teacher)&entity=[\w%.~-]+$/u,
  )
  .optional()
  .catch(undefined);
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
  link: z.unknown().optional().transform(meetingLink),
  place: TEXT,
  starts: TIME,
});

const ConsultationsSchema = z.object({
  name: z.string().trim().min(1),
  slots: entries(SlotSchema),
  type: z.literal('consultations'),
  // Set only when the consultations page was down: when the slots were read.
  updatedAt: z.unknown().optional().transform(readAt),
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
  timetable: TIMETABLE_PAGE,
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
  timetable: TIMETABLE_PAGE,
});

const RoomsSchema = z.object({
  rooms: entries(RoomSchema),
  type: z.literal('rooms'),
});

const PAYMENT_CODE = z.string().regex(/^[\dA-Z]{2,8}$/u);
const AMOUNT = z.number().positive().optional().catch(undefined);

const PaymentSchema = z.object({
  account: TEXT,
  amount: AMOUNT,
  amountNote: TEXT,
  // Participation per credit, by kind of study; the page takes &credits= too.
  creditPrices: entries(
    z.object({
      label: z.string().trim().min(1),
      price: z.number().positive(),
      url: z
        .string()
        .regex(
          /^https:\/\/payments\.finki-hub\.com\/[\da-z-]+\/\?choice=[\da-z-]+$/u,
        ),
    }),
  )
    .optional()
    .catch(undefined),
  perItem: TEXT,
  programme: PAYMENT_CODE.optional().catch(undefined),
  purposeCode: TEXT,
  revenueCode: PAYMENT_CODE,
  title: z.string().trim().min(1),
  // The fee's page on payments.finki-hub.com, which fills in the order.
  url: z.string().regex(/^https:\/\/payments\.finki-hub\.com\/[\da-z-]+\/$/u),
  variants: entries(
    z.object({
      amount: AMOUNT,
      label: z.string().trim().min(1),
      // The fee's page with this variant chosen.
      url: z
        .string()
        .regex(
          /^https:\/\/payments\.finki-hub\.com\/[\da-z-]+\/\?choice=[\da-z-]+$/u,
        )
        .optional()
        .catch(undefined),
    }),
  )
    .optional()
    .catch(undefined),
  when: TEXT,
});

const PaymentsSchema = z.object({
  items: entries(PaymentSchema),
  payee: z.string().trim().min(1),
  type: z.literal('payments'),
});

const ExamSessionSchema = z.object({
  ends: DATE,
  // The session as its schedule names it, "2026/2027 Јануари".
  session: z.string().trim().min(1),
  starts: DATE,
  // The schedule, once it is published.
  url: z
    .string()
    .regex(/^https:\/\/data\.finki-hub\.com\/exam-sessions\/[\da-z-]+$/u)
    .optional()
    .catch(undefined),
});

const ExamSessionsSchema = z.object({
  items: entries(ExamSessionSchema),
  type: z.literal('examSessions'),
});

const ExamSchema = z.object({
  // The codes of the buildings its rooms are in ("ТМФ").
  buildings: NAMES,
  // The names of its courses, when the title is not just the one name.
  courses: NAMES,
  // The English names of its courses.
  coursesEn: NAMES,
  date: DATE,
  ends: TIME.optional().catch(undefined),
  // Known only when the exams were looked up for a program.
  mandatory: z.boolean().optional().catch(undefined),
  rooms: TEXT,
  session: z.string().trim().min(1),
  starts: TIME.optional().catch(undefined),
  title: z.string().trim().min(1),
});

const ExamsSchema = z.object({
  // The course the exams were looked up for, when it was one course.
  course: TEXT,
  items: entries(ExamSchema),
  type: z.literal('exams'),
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

// The course's page on the recordings site, with how many recordings it has.
const RECORDINGS_PAGE_REGEX =
  /^https:\/\/recordings\.finki-hub\.com\/courses\/[a-z\d/-]+$/u;
const CourseRecordingsSchema = z.object({
  count: z.number().int().positive().optional().catch(undefined),
  url: z.string().regex(RECORDINGS_PAGE_REGEX),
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
  recordings: CourseRecordingsSchema.optional().catch(undefined),
  semester: z.number().int().min(1).max(10).optional().catch(undefined),
  type: z.literal('course'),
});

const WidgetSchema = z.discriminatedUnion('type', [
  AnnouncementsSchema,
  ConsultationsSchema,
  CourseSchema,
  ExamSessionsSchema,
  ExamsSchema,
  PaymentsSchema,
  RoomsSchema,
  StaffSchema,
]);

export type AnnouncementCard = z.infer<
  typeof AnnouncementsSchema
>['items'][number] & { board: string };
export type ConsultationSlot = z.infer<typeof SlotSchema>;
export type Course = z.infer<typeof CourseSchema>;
export type Exam = z.infer<typeof ExamSchema>;
export type ExamSession = z.infer<typeof ExamSessionSchema>;
export type PaymentCard = Omit<z.infer<typeof PaymentSchema>, 'variants'> & {
  // The labels of the variants the answer talks about.
  named: readonly string[];
  // The page that fills in the order, on the variant when only one is meant.
  orderUrl: string;
  payee: string;
  variants?: PaymentVariant[] | undefined;
};
export type PaymentVariant = NonNullable<
  z.infer<typeof PaymentSchema>['variants']
>[number] & {
  // The credits its amount is worked out for.
  credits?: number;
};
export type Person = {
  name: string;
  readAt?: string;
  slots: ConsultationSlot[];
  staff?: z.infer<typeof StaffSchema>;
};
export type Room = z.infer<typeof RoomSchema>;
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

// A Turkish "İ" would turn into two characters, "i" and a dot.
const lowerCase = (value: string): string =>
  value.replaceAll('İ', 'i').toLocaleLowerCase('mk');

// The first place the text has the needle as a whole word, ignoring case, so
// room "203" is not found inside "1203".
export const wordIndex = (text: string, needle: string): number =>
  boundedIndex(lowerCase(text), lowerCase(needle), true);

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

  // One announcement the answer links is already there; the cards are for
  // answers that go through several, or name one without its link.
  const [only] = found.size === 1 ? found.values().toArray() : [];
  return only !== undefined && answerFacts(answer).hasLink(only.item.url)
    ? []
    : byIndex(found.values(), 4);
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
  ç: 'ch',
  đ: 'gj',
  ë: 'e',
  ǵ: 'gj',
  ḱ: 'kj',
  š: 'sh',
  ş: 'sh',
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

// Macedonian Cyrillic in the plain Latin spelling of "Joksimoski", and Albanian and
// Turkish letters without their marks.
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
      people.set(key, {
        ...person,
        slots: mergeSlots(person.slots, upcoming),
        ...(widget.updatedAt !== undefined && { readAt: widget.updatedAt }),
      });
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

// Rooms with a name of their own, as answers in the other languages call them.
const ROOM_NAMES: Readonly<Record<string, readonly string[]>> = {
  Амфитеатар: [
    'amphitheatre',
    'amphitheater',
    'amfiteatri',
    'amfiteatër',
    'amfi',
  ],
  Деканат: ["dean's office", 'dekanati', 'dekanat', 'dekanlık'],
  Конференциска: [
    'conference room',
    'salla e konferencave',
    'konferans salonu',
  ],
  'Студентска Служба': [
    'student services',
    'student affairs',
    'shërbimi studentor',
    'shërbimi i studentëve',
    'öğrenci işleri',
  ],
};

// Where the answer writes the name, in Cyrillic ("Б3.2") or Latin ("B3.2").
const latinIndex = (answer: string, name: string): number =>
  firstOf([wordIndex(answer, name), wordIndex(toLatin(answer), toLatin(name))]);

const roomIndex = (answer: string, name: string): number =>
  firstOf([
    latinIndex(answer, name),
    ...(ROOM_NAMES[name] ?? []).map((other) => wordIndex(answer, other)),
  ]);

const LINK = /https?:\/\/\S+/gu;

// Two rooms share a name in different buildings (224 in МФ and in ТМФ): the
// answer then has to name the building too, or no card is shown, so the card
// never contradicts the answer.
const roomOfAnswer = (
  candidates: readonly Room[],
  answer: string,
): Room | undefined => {
  if (candidates.length === 1) {
    return candidates[0];
  }

  // The "finki" of a page's address is not a building.
  const words = answer.replaceAll(LINK, ' ');
  const named = candidates.filter(
    ({ building }) =>
      building !== undefined && latinIndex(words, building) !== -1,
  );
  return named.length === 1 ? named[0] : undefined;
};

export const selectRooms = (
  widgets: readonly Widget[],
  answer: string,
): Room[] => {
  const byName = new Map<string, Map<string, Room>>();

  for (const widget of widgets) {
    if (widget.type !== 'rooms') {
      continue;
    }

    for (const room of widget.rooms) {
      const key = room.name.toLocaleLowerCase('mk');
      const rooms = byName.getOrInsertComputed(
        key,
        () => new Map<string, Room>(),
      );
      const building = room.building?.toLocaleLowerCase('mk') ?? '';
      if (!rooms.has(building)) {
        rooms.set(building, room);
      }
    }
  }

  const found: Array<{ index: number; item: Room }> = [];

  for (const rooms of byName.values()) {
    const candidates = rooms.values().toArray();
    const index = roomIndex(answer, candidates[0]?.name ?? '');
    const room = index === -1 ? undefined : roomOfAnswer(candidates, answer);

    if (room !== undefined) {
      found.push({ index, item: room });
    }
  }

  return byIndex(found, 3);
};

// The courses the answer (or, failing that, the question) names.
export const selectCourses = (
  widgets: readonly Widget[],
  { answer, question }: Pick<CardContext, 'answer' | 'question'>,
): Course[] => {
  const courses = new Map<string, Course>();

  for (const widget of widgets) {
    if (widget.type !== 'course') {
      continue;
    }

    // A later lookup of the same course has the most fields.
    const key = widget.name.toLocaleLowerCase('mk');
    courses.set(key, { ...courses.get(key), ...widget });
  }

  const found: Array<{ index: number; item: Course }> = [];

  for (const course of courses.values()) {
    const index = answerOrQuestion(
      (text) =>
        firstOf([
          wordIndex(text, course.name),
          wordIndex(text, course.nameEn ?? ''),
          exactIndex(text, course.abbreviation),
          exactIndex(text, course.code),
        ]),
      answer,
      question,
    );
    if (index !== -1) {
      found.push({ index, item: course });
    }
  }

  return byIndex(found, 2);
};

const PAYMENT_PAGE = /https?:\/\/payments\.finki-hub\.com\S*/gu;
const STEM_LENGTH = 5;
const MIN_NAME_WORD = 3;
// "Индекс-продолжение" is two words, "Е-УКИМ" one.
const NAME_BREAK = /\s+|(?<=\p{Letter}{3})-(?=\p{Letter}{3})/u;

const wordStartIndex = (haystack: string, stem: string): number => {
  for (
    let index = haystack.indexOf(stem);
    index !== -1;
    index = haystack.indexOf(stem, index + 1)
  ) {
    if (index === 0 || !WORD_CHAR.test(haystack.charAt(index - 1))) {
      return index;
    }
  }

  return -1;
};

// Lower case, with "двегодишни" spelled as the labels do, "двогодишни".
const nameText = (value: string): string =>
  lowerCase(value).replaceAll('двегодишн', 'двогодишн');

const nameWords = (name: string): string[] => {
  const words = nameText(name).replaceAll(':', '').split(NAME_BREAK);
  const long = words.filter((word) => word.length >= MIN_NAME_WORD);

  // One word of several, as in "Në akreditim më të ri", would say too little.
  return long.length > 1 ? long : words;
};

// Where the answer names the fee, its words inflected as they may be:
// "мирувањето на студиите" names "Мирување на студиите". Every word of three
// letters or more must start a word of the answer.
const paymentNameIndex = (answer: string, name: string): number => {
  const haystack = nameText(answer);
  const indexes = nameWords(name).map((word) =>
    wordStartIndex(haystack, word.slice(0, STEM_LENGTH)),
  );

  return indexes.includes(-1) ? -1 : Math.min(...indexes);
};

// Numbers of denars, as "2.000 ден.", "**2000** денари" or "300 или 1.500
// денари", but not "100 дена".
const PRICES =
  /\d(?:[\d\s*,./–-]|или|и|до){0,40}(?:ден(?!\p{Letter})|денар|мкд)/giu;
const NUMBER = /\d+(?:\.\d{3})*(?:,\d+)?/gu;

// Whether the answer writes the amount as a price.
const writesAmount = (answer: string, amount: number | undefined): boolean =>
  amount !== undefined &&
  (answer.match(PRICES) ?? [])
    .flatMap((prices) => prices.match(NUMBER) ?? [])
    .some(
      (number) =>
        Number(number.replaceAll('.', '').replace(',', '.')) === amount,
    );

// A sentence or a line; the dots in "2.000" and "300 ден. за" end neither.
const SENTENCE =
  /(?:[^\n!.;?]|[!.;?](?!\s)|(?<=ден)\.(?!\s+\p{Uppercase_Letter}))+/gu;
// Not "оцена", "причина" or "платформа".
const MONEY =
  /(?<!\p{Letter})(?:денар|(?:на|у)?пла[тќ](?!ф)|чин[аи]|цен[аи]|такс|трошо)/iu;
const OTHER_MONEY = wordPattern([
  // English
  'cost',
  String.raw`fees?(?!\p{Letter})`,
  'paid',
  'pay',
  'price',
  // Albanian
  'çmim',
  'kushto',
  'pages[aeë]',
  'pagu',
  'taks[aë]',
  'taksit',
  // Turkish
  'fiyat',
  'harç',
  'öde(?!v)',
  'tutar(?!l)',
  'ücret',
]);
const NUMBER_CELL = /\|[\s*]*\d/u;

const isAboutMoney = (sentence: string): boolean =>
  MONEY.test(sentence) ||
  OTHER_MONEY.test(sentence) ||
  NUMBER_CELL.test(sentence) ||
  sentence.match(PRICES) !== null;

const NAME_AND = / (?:и|and|dhe|ve) /u;

// "Електронско запишување и заверување на семестар" goes by its first part too,
// where the same sentence gives its price.
const shortNameIndex = (
  sentence: string,
  name: string,
  amount: number | undefined,
): number => {
  const [short, rest] = name.split(NAME_AND, 2);

  return short !== undefined &&
    rest !== undefined &&
    writesAmount(sentence, amount)
    ? paymentNameIndex(sentence, amountText(short))
    : -1;
};

// Where the answer names the fee: all its words in one sentence, or anywhere
// when its price is there too. Words spread over an answer mean nothing alone:
// "диплома" and "други документи" are not "Документи по дипломирање". A fee of
// one word and a set price, as "Индекс", is an everyday word unless its sentence
// is about money or the next one gives its price. So is any translation of one
// word, as "Participation".
const oneNameIndex = (
  answer: string,
  name: string,
  amount: number | undefined,
  isTranslation: boolean,
): number => {
  const oneWord =
    (amount !== undefined || isTranslation) && !NAME_BREAK.test(name);
  const words = amountText(name);

  const sentences = answer.matchAll(SENTENCE).toArray();

  for (const [position, sentence] of sentences.entries()) {
    const full = paymentNameIndex(sentence[0], words);
    const index =
      full === -1 ? shortNameIndex(sentence[0], name, amount) : full;
    const next = sentences[position + 1]?.[0] ?? '';

    if (
      index !== -1 &&
      (!oneWord || isAboutMoney(sentence[0]) || writesAmount(next, amount))
    ) {
      return sentence.index + index;
    }
  }

  return !oneWord && writesAmount(answer, amount)
    ? paymentNameIndex(answer, words)
    : -1;
};

// The first of the fee's names in the answer, in any of the site's languages.
const feeIndex = (
  answer: string,
  name: string,
  amount: number | undefined,
): number => {
  const found = feeNames(name)
    .map((candidate) =>
      oneNameIndex(answer, candidate, amount, candidate !== name),
    )
    .filter((index) => index !== -1);

  return found.length === 0 ? -1 : Math.min(...found);
};

// Any mention of the fee "Мирување на студиите" also names its variant
// "Мирување".
const isInTitle = (title: string, label: string): boolean =>
  feeNames(title).some((name) =>
    feeNames(label).some((part) => paymentNameIndex(name, part) !== -1),
  );

// Studies whose participation depends on the credits: the order must not open on
// the price of the others when the answer covers these too.
const PER_CREDIT = wordPattern([
  'квот',
  'кофинанс',
  'стручни',
  // English
  'co-?financ',
  'professional stud',
  'quota',
  // Albanian
  'bashkëfinanc',
  'kuot',
  'studime(?:t|ve)? profes',
  // Turkish
  'eş finans',
  'kontenjan',
  'meslek',
  'ortak finans',
]);

// The variants the answer means, by name or by price, and the page to open. It
// opens on a variant only when no other one can be meant: a wrong fee filled in
// is worse than one left to choose.
const namedVariants = (
  { title, url, variants = [] }: z.infer<typeof PaymentSchema>,
  answer: string,
): Pick<PaymentCard, 'named' | 'orderUrl'> => {
  const named = variants.filter(
    ({ amount, label }) =>
      feeIndex(answer, label, undefined) !== -1 || writesAmount(answer, amount),
  );
  const [only, ...others] = named;
  const clear =
    only !== undefined &&
    others.length === 0 &&
    feeIndex(answer, only.label, only.amount) !== -1 &&
    !isInTitle(title, only.label) &&
    !(only.label.startsWith(`${title}: `) && PER_CREDIT.test(answer));

  return {
    named: named.map(({ label }) => label),
    orderUrl: (clear ? only.url : undefined) ?? url,
  };
};

// A variant labelled with its fee, as "Партиципација: Двогодишни магистерски
// студии", concerns only some students: it shows only when the answer names it,
// and without the fee. Its price then stands instead of how the others work
// theirs out.
const withShownVariants = (
  { amountNote, variants = [], ...payment }: PaymentCard,
  answer: string,
): PaymentCard => {
  const prefix = `${payment.title}: `;
  const short = (label: string) =>
    label.startsWith(prefix) ? label.slice(prefix.length) : label;
  const kept = variants
    .filter(
      ({ label }) => !label.startsWith(prefix) || payment.named.includes(label),
    )
    .map((variant) => ({ ...variant, label: short(variant.label) }));
  const replacesNote =
    payment.named.some((label) => label.startsWith(prefix)) &&
    !PER_CREDIT.test(answer);

  return {
    ...payment,
    ...(amountNote !== undefined && !replacesNote && { amountNote }),
    ...(kept.length > 0 && { variants: kept }),
    named: payment.named.map((label) => short(label)),
  };
};

// "30 кредити", and every number of "30 или 36 кредити" and "21–35 ЕКТС".
const CREDITS =
  /(?<![\d.,])(?<counts>\d{1,3}(?:[\s*]*(?:[,/и–-]|или|до)[\s*]*\d{1,3})*)[\s*]*(?:ектс|ects|кредит)/giu;
const MASTERS =
  /магист|едногодишн|двогодишн|master(?!card)|yüksek lisans|one-year|two-year|njëvjeçar|dyvjeçar/u;

// What starts the name of each kind of study.
const KIND_STEMS: Readonly<Record<string, readonly string[]>> = {
  'Државна квота': ['држав', 'state quota', 'state-funded', 'shtet', 'devlet'],
  Кофинансирање: [
    'кофин',
    'cofin',
    'co-fin',
    'bashkëfin',
    'eş finans',
    'ortak finans',
  ],
  'Стручни студии за програмирање': [
    'струч',
    'professional stud',
    'studimet profes',
    'studimeve profes',
    'meslek',
  ],
};

const kindStems = (label: string): readonly string[] =>
  KIND_STEMS[label] ?? [nameText(label).slice(0, STEM_LENGTH)];

// The kind of study and credits whose participation the answer works out, as a
// variant that opens the order on both. Only when the answer covers one kind of
// study and gives one such price: a wrong fee filled in is worse than none.
const creditVariant = (
  { creditPrices = [] }: z.infer<typeof PaymentSchema>,
  answer: string,
): PaymentVariant | undefined => {
  const content = nameText(answer);

  if (MASTERS.test(content)) {
    return undefined;
  }

  const [kind, ...otherKinds] = creditPrices.filter(({ label }) =>
    kindStems(label).some((stem) => wordStartIndex(content, stem) !== -1),
  );
  const credits = [
    ...new Set(
      answer
        .matchAll(CREDITS)
        .flatMap(({ groups }) => groups?.['counts']?.match(/\d+/gu) ?? [])
        .map(Number),
    ),
  ];
  // One credit only states the price per credit.
  // The products of every kind, so that a sum for another one is not taken.
  const [match, ...otherMatches] = creditPrices.flatMap(
    ({ label, price, url }) =>
      credits
        .map((count) => ({ amount: Math.ceil(count * price), count }))
        .filter(
          ({ amount, count }) => count > 1 && writesAmount(answer, amount),
        )
        .map(({ amount, count }) => ({ amount, count, label, url })),
  );

  return match !== undefined &&
    otherMatches.length === 0 &&
    otherKinds.length === 0 &&
    match.label === kind?.label
    ? {
        amount: match.amount,
        credits: match.count,
        label: match.label,
        url: `${match.url}&credits=${String(match.count)}`,
      }
    : undefined;
};

const paymentCardOf = (
  { amountNote, ...payment }: z.infer<typeof PaymentSchema> & { payee: string },
  answer: string,
): PaymentCard => {
  const credit = creditVariant(payment, answer);

  if (credit === undefined) {
    return withShownVariants(
      { ...payment, amountNote, ...namedVariants(payment, answer) },
      answer,
    );
  }

  return {
    ...payment,
    named: [credit.label],
    orderUrl: credit.url ?? payment.url,
    variants: [credit],
  };
};

// The fees the answer names, by their title or one of their variants, as on
// the web chat.
export const selectPayments = (
  widgets: readonly Widget[],
  answerText: string,
): PaymentCard[] => {
  // The words of a page's address are not the answer's.
  const answer = amountText(answerText.replaceAll(PAYMENT_PAGE, ' '));
  const found = new Map<string, { index: number; item: PaymentCard }>();

  for (const widget of widgets) {
    if (widget.type !== 'payments') {
      continue;
    }

    for (const payment of widget.items) {
      const index = firstOf(
        [
          { amount: payment.amount, label: payment.title },
          ...(payment.variants ?? []),
        ].map(({ amount, label }) => feeIndex(answer, label, amount)),
      );

      if (index !== -1 && !found.has(payment.url)) {
        found.set(payment.url, {
          index,
          item: paymentCardOf({ ...payment, payee: widget.payee }, answer),
        });
      }
    }
  }

  // Five fees make up a semester.
  return byIndex(found.values(), 6);
};

// The sessions whose first or last day the answer gives, in its order. A date
// of another year is another session's, so an answer about a past one gets no
// card of a coming one.
export const selectExamSessions = (
  widgets: readonly Widget[],
  answer: string,
): ExamSession[] => {
  const dates = answerDates(answer);
  const found = new Map<string, { index: number; item: ExamSession }>();

  for (const widget of widgets) {
    if (widget.type !== 'examSessions') {
      continue;
    }

    for (const item of widget.items) {
      const indexes = [item.starts, item.ends].flatMap((day) =>
        dayMentions(dates, day),
      );

      if (indexes.length > 0) {
        found.set(item.session, { index: Math.min(...indexes), item });
      }
    }
  }

  return byIndex(found.values(), 4);
};

const MAX_EXAMS = 12;

const examOrder = (exam: Exam): string => `${exam.date} ${exam.starts ?? ''}`;

// The names a text mentions, in lowercase. A longer one hides a shorter one
// inside it, so „Веројатност и статистика“ is not also „Статистика“.
const mentionedNames = (
  answer: string,
  names: readonly string[],
): Set<string> => {
  const longestFirst = [
    ...new Set(names.map((name) => name.toLocaleLowerCase('mk'))),
  ].toSorted((a, b) => b.length - a.length);
  const mentioned = new Set<string>();
  let rest = answer.toLocaleLowerCase('mk');

  for (const name of longestFirst) {
    if (wordIndex(rest, name) === -1) {
      continue;
    }

    mentioned.add(name);
    rest = rest.replaceAll(name, '|');
  }

  return mentioned;
};

// Schedules write "Калкулус/ Математика 1", so its courses' names count too.
const examNames = ({ courses = [], coursesEn = [], title }: Exam): string[] => [
  title,
  ...courses,
  ...coursesEn,
];

// The exams of a program in two groups, when it has both kinds among them.
export const examGroups = (
  exams: readonly Exam[],
): undefined | { elective: Exam[]; mandatory: Exam[] } => {
  const mandatory = exams.filter((exam) => exam.mandatory === true);
  const elective = exams.filter((exam) => exam.mandatory === false);

  return mandatory.length > 0 &&
    elective.length > 0 &&
    mandatory.length + elective.length === exams.length
    ? { elective, mandatory }
    : undefined;
};

// The coming exams whose day the answer gives, mandatory ones first, then
// soonest first. Many exams share a day, so one from a list of several courses
// must also be named.
export const selectExams = (
  widgets: readonly Widget[],
  { answer, now, question }: CardContext,
): Exam[] => {
  const dates = answerDates(answer);
  const found = new Map<string, Exam>();

  for (const widget of widgets) {
    if (widget.type !== 'exams') {
      continue;
    }

    const names = widget.items.flatMap(examNames);
    const inAnswer = mentionedNames(answer, names);
    const inQuestion = mentionedNames(question, names);

    for (const exam of widget.items) {
      const named =
        widget.course !== undefined ||
        examNames(exam).some((name) => {
          const key = name.toLocaleLowerCase('mk');
          return inAnswer.has(key) || inQuestion.has(key);
        });

      if (
        named &&
        `${exam.date}T${exam.ends ?? '23:59'}` > now &&
        dayMentions(dates, exam.date).length > 0
      ) {
        found.set(`${exam.title}|${examOrder(exam)}`, exam);
      }
    }
  }

  const exams = found
    .values()
    .toArray()
    .toSorted((a, b) => (examOrder(a) < examOrder(b) ? -1 : 1));
  const groups = examGroups(exams);

  return (
    groups === undefined ? exams : [...groups.mandatory, ...groups.elective]
  ).slice(0, MAX_EXAMS);
};
