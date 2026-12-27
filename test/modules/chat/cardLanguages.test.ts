import { describe, expect, it } from 'vitest';

import { answerFacts } from '@/modules/chat/utils/answerFacts.js';
import { answerCards } from '@/modules/chat/utils/cards.js';
import {
  parseWidgets,
  selectCourses,
  selectExams,
  selectExamSessions,
  selectPayments,
  selectPeople,
  selectRooms,
} from '@/modules/chat/utils/cardSelection.js';
import { LANGUAGES, withLanguage } from '@/translations/language.js';

const NOW = '2026-12-27T10:00';

const pageUrl = (slug: string) => `https://payments.finki-hub.com/${slug}/`;
const fee = (slug: string, title: string, amount?: number) => ({
  ...(amount !== undefined && { amount }),
  revenueCode: '723019',
  title,
  url: pageUrl(slug),
});
const variant = (
  slug: string,
  choice: string,
  label: string,
  amount: number,
) => ({
  amount,
  label,
  url: `${pageUrl(slug)}?choice=${choice}`,
});

const DATABASES = 'Бази на податоци';

const EXAM_DAY = '2027-01-13';

const WIDGETS = parseWidgets([
  {
    items: [
      {
        ...fee('participation', 'Партиципација'),
        creditPrices: [
          {
            label: 'Државна квота',
            price: 205,
            url: `${pageUrl('participation')}?choice=state`,
          },
          {
            label: 'Кофинансирање',
            price: 410,
            url: `${pageUrl('participation')}?choice=cofinanced`,
          },
        ],
      },
      fee('iksa', 'ИКСА', 750),
      fee(
        'late-enrollment',
        'Задоцнето запишување или плаќање на семестар',
        1_500,
      ),
      fee('late-exam-registration', 'Задоцнето пријавување испит', 1_000),
      fee('program-specifics', 'Специфики на студиска програма', 1_000),
      {
        ...fee('study-freeze', 'Мирување на студиите', 2_000),
        variants: [
          variant('study-freeze', 'freeze', 'Мирување', 2_000),
          variant('study-freeze', 'resume', 'Продолжување по мирување', 2_000),
        ],
      },
      {
        ...fee('program-change', 'Промена на студиска програма', 2_000),
        variants: [
          variant('program-change', 'same', 'Од иста акредитација', 2_000),
          variant('program-change', 'newer', 'Од понова акредитација', 3_000),
        ],
      },
    ],
    payee: 'Трезор',
    type: 'payments',
  },
  {
    items: [
      {
        ends: '2027-02-12',
        session: 'Јануарска сесија 2026/2027',
        starts: '2027-01-18',
        url: 'https://finki.ukim.mk/?p=1',
      },
      {
        ends: '2027-06-30',
        session: 'Јунска сесија 2026/2027',
        starts: '2027-06-07',
        url: 'https://finki.ukim.mk/?p=2',
      },
    ],
    type: 'examSessions',
  },
  {
    course: DATABASES,
    items: [
      {
        date: EXAM_DAY,
        ends: '12:00',
        session: 'Втор колоквиум',
        starts: '08:00',
        title: DATABASES,
      },
    ],
    type: 'exams',
  },
  {
    semesters: [
      {
        end: '2027-01-15',
        kind: 'WINTER',
        start: '2026-10-01',
        year: '2026-2027',
      },
      {
        end: '2027-05-28',
        kind: 'SUMMER',
        start: '2027-02-15',
        year: '2026-2027',
      },
    ],
    type: 'semester',
  },
  {
    code: 'F23L3W004',
    credits: 6,
    name: DATABASES,
    nameEn: 'Databases',
    type: 'course',
  },
  {
    rooms: [
      { building: 'ТМФ', name: '215' },
      { building: 'ФИНКИ', name: 'Студентска Служба' },
      { building: 'Бараки', name: 'Б3.2' },
    ],
    type: 'rooms',
  },
  { email: 'dimitar@finki.ukim.mk', name: 'Димитар Трајанов', type: 'staff' },
]);

type Texts = Record<(typeof LANGUAGES)[number], string>;

const context = (answer: string, question = '') => ({
  answer,
  now: NOW,
  question,
});

const cards = {
  courses: (answer: string, question?: string) =>
    selectCourses(WIDGETS, context(answer, question)).map(({ name }) => name),
  exams: (answer: string, question?: string) =>
    selectExams(WIDGETS, context(answer, question)).map(({ date }) => date),
  examSessions: (answer: string) =>
    selectExamSessions(WIDGETS, answer).map(({ starts }) => starts),
  payments: (answer: string) =>
    selectPayments(WIDGETS, answer).map(({ orderUrl }) =>
      orderUrl.replace('https://payments.finki-hub.com/', ''),
    ),
  people: (answer: string, question?: string) =>
    selectPeople(WIDGETS, context(answer, question)).map(({ name }) => name),
  rooms: (answer: string) =>
    selectRooms(WIDGETS, answer).map(({ name }) => name),
};

const CASES: Array<{
  answer: Texts;
  expected: string[];
  kind: keyof typeof cards;
  name: string;
  question?: Texts;
}> = [
  {
    answer: {
      en: 'The late exam registration penalty is **1,000 denars per exam**.',
      mk: 'За задоцнето пријавување испит се плаќа **1.000 денари за секој испит**.',
      sq: 'Për paraqitje të vonuar të provimit paguan **1.000 denarë për çdo provim**.',
      tr: 'Geç sınav kaydı için ceza **her sınav için 1.000 denardır**.',
    },
    expected: ['late-exam-registration/'],
    kind: 'payments',
    name: 'a fee by its name',
  },
  {
    answer: {
      en: 'A change of study programme to a newer accreditation costs **3,000 denars**.',
      mk: 'Промена на студиска програма од понова акредитација чини **3.000 денари**.',
      sq: 'Ndryshimi i programit të studimit në një akreditim më të ri kushton **3.000 denarë**.',
      tr: 'Daha yeni akreditasyona program değişikliği **3.000 denar** tutar.',
    },
    expected: ['program-change/?choice=newer'],
    kind: 'payments',
    name: 'the choice of a fee by its price',
  },
  {
    answer: {
      en: 'Participation for 30 credits in the state quota is **6,150 denars**.',
      mk: 'Партиципацијата за 30 кредити во државна квота е **6.150 денари**.',
      sq: 'Participimi për 30 kredite në kuotën shtetërore është **6.150 denarë**.',
      tr: 'Devlet kontenjanında 30 kredi için katkı payı **6.150 denardır**.',
    },
    expected: ['participation/?choice=state&credits=30'],
    kind: 'payments',
    name: 'participation worked out from the credits',
  },
  {
    answer: {
      en: 'The January session is from **18 January to 12 February 2027**.',
      mk: 'Јануарската сесија е од **18 јануари до 12 февруари 2027**.',
      sq: 'Afati i janarit është **18 janar–12 shkurt 2027**.',
      tr: 'Ocak dönemi **18 Ocak – 12 Şubat 2027** arasındadır.',
    },
    expected: ['2027-01-18'],
    kind: 'examSessions',
    name: 'an exam session by its dates',
  },
  {
    answer: {
      en: 'The second midterm is on **January 13th, 2027, 08:00–12:00**.',
      mk: 'Вториот колоквиум е на **13 јануари 2027, од 08:00 до 12:00**.',
      sq: 'Kolokuiumi i dytë është më **13 janar 2027, 08:00–12:00**.',
      tr: "İkinci ara sınav **13 Ocak 2027'de, 08.00–12.00** arasında.",
    },
    expected: [EXAM_DAY],
    kind: 'exams',
    name: 'an exam by its day',
  },
  {
    answer: {
      en: '**Databases** is worth 6 credits.',
      mk: '**Бази на податоци** носи 6 кредити.',
      sq: '**Databases** ka 6 kredite.',
      tr: '**Databases** 6 kredidir.',
    },
    expected: [DATABASES],
    kind: 'courses',
    name: 'a course by its English name',
  },
  {
    answer: {
      en: 'You can find it in Lab 215 (TMF) or in B3.2.',
      mk: 'Ќе ја најдеш во Лаб 215 (ТМФ) или во Б3.2.',
      sq: 'E gjen në Lab 215 (TMF) ose në B3.2.',
      tr: 'Lab 215 (TMF) veya B3.2 numaralı derslikte.',
    },
    expected: ['215', 'Б3.2'],
    kind: 'rooms',
    name: 'rooms',
  },
  {
    answer: {
      en: 'Student services is in TMF.',
      mk: 'Студентска служба е во ТМФ.',
      sq: 'Shërbimi studentor ndodhet në TMF.',
      tr: 'Öğrenci İşleri TMF binasında.',
    },
    expected: ['Студентска Служба'],
    kind: 'rooms',
    name: 'the student services office',
  },
  {
    answer: {
      en: 'Professor Dimitar Trajanov teaches it.',
      mk: 'Го предава проф. Димитар Трајанов.',
      sq: 'E ligjëron prof. Dimitar Trajanov.',
      tr: 'Dersi Prof. Dimitar Trajanov veriyor.',
    },
    expected: ['Димитар Трајанов'],
    kind: 'people',
    name: 'a professor',
  },
];

describe('answers in other languages', () => {
  it.each([
    ['It costs MKD 2,000 to freeze your studies.', 'study-freeze/'],
    ['Studies can be frozen, and 2,000 students do.', ''],
    ['See https://payments.finki-hub.com/late-exam-registration/', ''],
    [
      'The “Задоцнето пријавување испит” (late exam registration) fee is 1,000 MKD.',
      'late-exam-registration/',
    ],
    ['IKSA, 750 den. bir kez ödenir.', 'iksa/'],
    ['Tuition for foreign students is €2,000 per 60 ECTS.', ''],
    ['You can ask about financial aid at student services.', ''],
    ['See the index pages of the site.', ''],
    ['Your participation in the workshop is free.', ''],
    ['The server keeps freezing.', ''],
    ['Regjistrimi i semestrit kushton 1.500 denarë.', ''],
    [
      'Participation for 30 credits in the state quota is 6,150 denars, also by Mastercard.',
      'participation/?choice=state&credits=30',
    ],
    ['Akreditimi 2023 është i ri.', ''],
    [
      'The rulebook states that participation with co-financing is 12,300 denars for 30 credits.',
      'participation/?choice=cofinanced&credits=30',
    ],
    ['Geç sınav kayıt cezası 1.000 denardır.', 'late-exam-registration/'],
    [
      "Participation for master's students is 6,150 denars for 30 credits.",
      'participation/',
    ],
    [
      'Participation in the state quota is 6,150 denars for 30 credits or 7,380 denars for 36 credits.',
      'participation/',
    ],
    [
      'Me bashkëfinancim, participimi për 24 kredite është 9.840 denarë.',
      'participation/?choice=cofinanced&credits=24',
    ],
  ])('payments: %s', (answer, page) => {
    expect(cards.payments(answer)).toStrictEqual(page === '' ? [] : [page]);
  });

  it.each([
    ['The exam is on the 13th of January.', [EXAM_DAY]],
    ['The exam is on 13/01/2027.', [EXAM_DAY]],
    ['The exam was on January 13, 2026.', []],
    ['Up to 13 jan students.', []],
    ['There are 13. January 15 is the first day.', []],
    ['1. January 13, 2027', [EXAM_DAY]],
    ['Room 13 Jana Petrova.', []],
    ["Sınav 13 Ocak'ta.", [EXAM_DAY]],
    ['Provimi mbahet më 13 janarit.', [EXAM_DAY]],
  ])('exams: %s', (answer, dates) => {
    expect(cards.exams(answer)).toStrictEqual(dates);
  });
});

describe.each(LANGUAGES)('cards under an answer in %s', (language) => {
  it.each(CASES)('$kind: $name', ({ answer, expected, kind, question }) => {
    expect(cards[kind](answer[language], question?.[language])).toStrictEqual(
      expected,
    );
  });

  it('shows none for an answer about something else', () => {
    const other: Texts = {
      en: 'Three students may have registered 1,000 times; 10 may pass.',
      mk: 'Трите студенти се пријавија 1.000 пати.',
      sq: 'Tre studentë u regjistruan 1.000 herë.',
      tr: 'Üç öğrenci 1.000 kez kaydoldu.',
    };

    for (const kind of [
      'payments',
      'examSessions',
      'exams',
      'rooms',
      'people',
    ] as const) {
      expect(cards[kind](other[language], '')).toStrictEqual([]);
    }
  });
});

describe('the fee cards', () => {
  const WIDGET = {
    items: [
      {
        amount: 2_000,
        perItem: '200 ден. × Број на признаени испити',
        revenueCode: '723019',
        title: 'Промена на студиска програма',
        url: pageUrl('program-change'),
        variants: [{ amount: 3_000, label: 'Од понова акредитација' }],
        when: 'секој семестар',
      },
    ],
    payee: 'Трезор',
    type: 'payments',
  };

  it("are in the server's language", () => {
    const [card] = withLanguage('tr', () =>
      answerCards(
        [WIDGET],
        context('Program değişikliği 3.000 denar tutar.'),
      ).map((embed) => embed.toJSON()),
    );

    expect(card?.title).toBe('Program değişikliği');
    expect(card?.description).toContain('Daha yeni akreditasyona');
    expect(card?.description).toContain('+ 200 den. × tanınan sınav sayısı');
    expect(card?.fields).toContainEqual(
      expect.objectContaining({ value: 'her yarıyıl' }),
    );
  });
});

describe("the course's semester", () => {
  it.each([
    ['It is a 4th semester course.', true],
    ['Lënda është në semestër 4.', true],
    ['Ders 4. yarıyılda.', true],
    ['The programme lasts 4 semesters.', false],
    ['Programı 4 yarıyıl sürer.', false],
  ])('in "%s"', (answer, stated) => {
    expect(answerFacts(answer).statesSemester(4)).toBe(stated);
  });
});
