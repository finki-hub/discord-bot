import type { APIEmbed, EmbedBuilder, Message } from 'discord.js';

import { describe, expect, it, test, vi } from 'vitest';

import {
  answerCards,
  denars,
  showCards,
  wrapLinks,
} from '@/modules/chat/utils/cards.js';

const NOW = '2026-12-02T12:00';

const staff = {
  email: 'boban.joksimoski@finki.ukim.mk',
  name: 'Бобан Јоксимоски',
  office: '225',
  photo: 'https://finki.ukim.mk/wp-content/uploads/boban.jpg',
  position: 'Вонреден професор',
  profile: 'https://finki.ukim.mk/staff/boban-joksimoski',
  timetable:
    'https://timetables.finki-hub.com/?view=teacher&entity=%D0%91%D0%BE%D0%B1%D0%B0%D0%BD',
  type: 'staff',
};

const consultations = {
  name: 'Бобан Јоксимоски',
  slots: [
    { date: '2026-12-02', day: 'Среда', ends: '11:00', starts: '09:00' },
    {
      date: '2026-12-03',
      day: 'Четврток',
      ends: '14:00',
      place: 'Б2.2',
      starts: '12:00',
    },
  ],
  type: 'consultations',
};

const course = {
  abbreviation: 'ОС',
  code: 'F23L2S017',
  credits: 6,
  mandatory: ['КН', 'ПИТ'],
  name: 'Оперативни системи',
  professors: ['Дејан Спасов'],
  semester: 4,
  type: 'course',
};

const embedsOf = (
  widgets: readonly unknown[],
  answer: string,
  question = '',
): APIEmbed[] =>
  answerCards(widgets, { answer, now: NOW, question }).map((embed) =>
    embed.toJSON(),
  );

describe('answer cards', () => {
  test('joins a person with the consultations that have not ended', () => {
    const [card] = embedsOf(
      [staff, consultations],
      'Консултациите на проф. Јоксимоски се во четврток.',
    );

    expect(card?.title).toBe('Бобан Јоксимоски');
    expect(card?.url).toBe(staff.profile);
    expect(card?.thumbnail?.url).toBe(staff.photo);
    expect(card?.fields).toStrictEqual([
      { inline: true, name: 'Кабинет', value: '225' },
      { inline: true, name: 'Електронска пошта', value: staff.email },
      {
        inline: true,
        name: 'Распоред',
        value: `[Часови](${staff.timetable})`,
      },
      {
        name: 'Консултации',
        value: '**четврток 3.12.** 12:00–14:00 · Б2.2',
      },
    ]);
  });

  test('links online consultations and says when stale slots were read', () => {
    const [card] = embedsOf(
      [
        {
          ...consultations,
          slots: [
            {
              ...consultations.slots[1],
              link: 'https://teams.microsoft.com/l/a',
            },
            {
              date: '2026-12-04',
              day: 'Петок',
              ends: '14:00',
              link: 'https://evil.example/a',
              starts: '12:00',
            },
          ],
          updatedAt: '2026-12-01T21:40+01:00',
        },
      ],
      'Консултациите на проф. Јоксимоски се во четврток.',
    );

    expect(card?.fields?.[0]?.value).toBe(
      '**четврток 3.12.** 12:00–14:00 · Б2.2 · [Онлајн линк](https://teams.microsoft.com/l/a)\n**петок 4.12.** 12:00–14:00',
    );
    expect(card?.footer?.text).toContain('1.12. во 21:40');
  });

  test('finds a person from the question or a Latin spelling', () => {
    expect(
      embedsOf([staff], 'Кабинетот е 225.', 'Каде е кабинетот на Јоксимоски?'),
    ).toHaveLength(1);
    expect(embedsOf([staff], 'Professor Joksimoski is in 225.')).toHaveLength(
      1,
    );
    expect(embedsOf([staff], 'Кабинетот е 225.')).toHaveLength(0);
  });

  test('shows a course by its abbreviation only as written', () => {
    const [card] = embedsOf([course], 'ОС носи 6 кредити.');

    expect(card?.title).toBe('Оперативни системи (ОС)');
    expect(card?.url).toBe('https://courses.finki-hub.com/?course=F23L2S017');
    // The answer gives the credits, so the card leaves them out.
    expect(card?.fields?.slice(0, 2)).toStrictEqual([
      { inline: true, name: 'Код', value: 'F23L2S017' },
      { inline: true, name: 'Семестар', value: '4 (летен)' },
    ]);
    expect(card?.fields?.map((field) => field.name)).not.toContain('Кредити');

    const both = embedsOf(
      [
        course,
        {
          ...course,
          abbreviation: 'БП',
          code: 'F23L2W002',
          name: 'Бази на податоци',
        },
      ],
      'ОС и БП носат по 6 кредити.',
    );

    expect(both[0]?.fields?.map((field) => field.name)).toContain('Кредити');
    expect(embedsOf([course], 'Види ос.')).toHaveLength(0);

    const [codeless] = embedsOf(
      [{ ...course, code: undefined }],
      'ОС носи 6 кредити.',
    );

    expect(codeless?.url).toBe(
      `https://courses.finki-hub.com/?course=${encodeURIComponent('Оперативни системи')}`,
    );
  });

  test('links a course recordings page from its own site only', () => {
    const url =
      'https://recordings.finki-hub.com/courses/semester-4/operativni-sistemi';
    const [card] = embedsOf(
      [{ ...course, recordings: { count: 26, url } }],
      'ОС има снимки.',
    );

    expect(card?.fields).toContainEqual({
      name: 'Снимки',
      value: `[26 снимки](${url})`,
    });

    const [foreign] = embedsOf(
      [{ ...course, recordings: { url: 'https://example.com/courses/os' } }],
      'ОС има снимки.',
    );

    expect(foreign?.fields?.map((field) => field.name)).not.toContain('Снимки');
  });

  test('links the person’s and the room’s classes on the timetables site', () => {
    const [person] = embedsOf([staff], 'Јоксимоски е во 225.');

    expect(person?.fields).toContainEqual({
      inline: true,
      name: 'Распоред',
      value: `[Часови](${staff.timetable})`,
    });

    const [room] = embedsOf(
      [
        {
          rooms: [
            {
              name: '223',
              timetable: 'https://evil.example/?view=classroom&entity=223',
            },
          ],
          type: 'rooms',
        },
      ],
      'Часот е во 223.',
    );

    expect(room?.title).toBe('223');
    expect(room?.fields ?? []).toHaveLength(0);

    const roomPage =
      'https://timetables.finki-hub.com/?view=classroom&entity=223';
    const [linked] = embedsOf(
      [{ rooms: [{ name: '223', timetable: roomPage }], type: 'rooms' }],
      'Часот е во 223.',
    );

    expect(linked?.fields).toContainEqual({
      inline: true,
      name: 'Распоред',
      value: `[Часови](${roomPage})`,
    });
  });

  test('shows only the announcements the answer links or names', () => {
    const board = [
      {
        board: 'огласи',
        items: [
          {
            id: 2_177,
            title: 'Распоред за испити',
            url: 'https://finki.ukim.mk/?p=2177',
          },
          {
            id: 1,
            title: 'Лажен оглас',
            url: 'https://finki.example.com/?p=1',
          },
          {
            id: 21_779,
            title: 'Друг оглас',
            url: 'https://finki.ukim.mk/?p=21779',
          },
        ],
        type: 'announcements',
      },
    ];
    const cards = embedsOf(
      board,
      'Види https://finki.ukim.mk/?p=2177 и „Друг оглас“. Лажен оглас.',
    );

    expect(cards.map((card) => card.title)).toStrictEqual([
      'Распоред за испити',
      'Друг оглас',
    ]);
    // One linked announcement is already in the answer.
    expect(
      embedsOf(board, 'Види https://finki.ukim.mk/?p=2177 за повеќе.'),
    ).toHaveLength(0);
  });

  test('skips malformed cards and keeps within the field limit', () => {
    const many = {
      ...course,
      professors: Array.from(
        { length: 200 },
        (_, index) => `Професор ${index}`,
      ),
    };
    const cards = embedsOf(
      [{ type: 'course' }, { rooms: 'none', type: 'rooms' }, many],
      'Оперативни системи.',
    );

    expect(cards).toHaveLength(1);
    const lengths = (cards[0]?.fields ?? []).map((field) => field.value.length);
    expect(Math.max(...lengths)).toBeLessThanOrEqual(1_024);
  });

  test('wraps links so the answer shows no previews', () => {
    expect(
      wrapLinks(
        'Види [огласот](https://finki.ukim.mk/?p=1), https://finki.ukim.mk/a. ' +
          '(https://finki.ukim.mk/b) **https://finki.ukim.mk/c** <https://finki.ukim.mk/d>',
      ),
    ).toBe(
      'Види [огласот](<https://finki.ukim.mk/?p=1>), <https://finki.ukim.mk/a>. ' +
        '(<https://finki.ukim.mk/b>) **<https://finki.ukim.mk/c>** <https://finki.ukim.mk/d>',
    );
  });
});

const cardsFor = () =>
  answerCards([staff], { answer: 'Јоксимоски', now: NOW, question: '' });

const answerMessage = (content: string) => {
  const edited = { id: 'answer' } as Message;
  const message = {
    content,
    edit: vi.fn<(options: unknown) => Promise<Message>>(async () => edited),
    fetch: async () => message,
  };
  return { edited, message };
};

describe('payment cards', () => {
  test('writes amounts the Macedonian way', () => {
    expect(denars(2_000)).toBe('2.000 ден.');
    expect(denars(1_234_567.5)).toBe('1.234.567,50 ден.');
  });

  const payments = {
    items: [
      {
        account: 'ФИНКИ: 160016170078813',
        amount: 2_000,
        programme: '41',
        purposeCode: 'STDY',
        revenueCode: '723012',
        title: 'Мирување на студиите',
        url: 'https://payments.finki-hub.com/study-freeze/',
        variants: [{ amount: 2_000, label: 'Продолжување по мирување' }],
      },
      {
        amount: 750,
        revenueCode: '723012',
        title: 'ИКСА',
        url: 'https://payments.finki-hub.com/iksa/',
      },
      {
        amount: 1,
        revenueCode: '723012',
        title: 'Лажна',
        url: 'https://evil.example/fee/',
      },
    ],
    payee: 'Трезор на Министерството за финансии, 100000000063095',
    type: 'payments',
  };

  test('shows the fees the answer names, with the order page', () => {
    const cards = embedsOf(
      [payments],
      'За мирувањето на студиите плаќате 2.000 денари. Лажна уплата нема.',
    );

    expect(cards.map((card) => card.title)).toStrictEqual([
      'Мирување на студиите',
    ]);
    expect(cards[0]?.url).toBe('https://payments.finki-hub.com/study-freeze/');
    expect(cards[0]?.description).toContain('2.000 ден.');
    expect(cards[0]?.description).toContain('Пополни уплатница');
    expect(cards[0]?.fields?.map((field) => field.value)).toContain('723012');
    expect(
      embedsOf([payments], 'Партиципацијата зависи од кредитите.'),
    ).toHaveLength(0);
  });

  const payment = (fee: object) => ({
    items: [{ revenueCode: '723019', ...fee }],
    payee: payments.payee,
    type: 'payments',
  });

  it('lists the fees of a semester on one card', () => {
    const page = 'https://payments.finki-hub.com';
    const fee = (title: string, id: string, rest: object) => ({
      revenueCode: '723012',
      title,
      url: `${page}/${id}/`,
      when: 'секој семестар',
      ...rest,
    });
    const cards = embedsOf(
      [
        {
          items: [
            fee('Партиципација', 'participation', {
              creditPrices: [
                {
                  label: 'Државна квота',
                  price: 205,
                  url: `${page}/participation/?choice=state`,
                },
              ],
            }),
            fee('Специфики на студиска програма', 'program-specifics', {
              amount: 1_000,
            }),
            fee('Е-УКИМ', 'e-ukim', { amount: 350 }),
            fee('ИКСА', 'iksa', {
              amount: 750,
              when: 'само во зимски семестар',
            }),
          ],
          payee: payments.payee,
          type: 'payments',
        },
      ],
      'За 30 кредити во државна квота партиципацијата е 6.150 денари, спецификите на студиската програма 1.000 денари, Е-УКИМ 350 денари и ИКСА 750 денари.',
    );

    expect(cards).toHaveLength(1);
    expect(cards[0]?.title).toBe('Уплати');
    expect(cards[0]?.description?.split('\n\n')).toStrictEqual([
      `**[Партиципација](${page}/participation/?choice=state&credits=30)** · секој семестар\nДржавна квота, 30 кредити: 6.150 ден.`,
      `**[Специфики на студиска програма](${page}/program-specifics/)**: 1.000 ден. · секој семестар`,
      `**[Е-УКИМ](${page}/e-ukim/)**: 350 ден. · секој семестар`,
      `**[ИКСА](${page}/iksa/)**: 750 ден. · само во зимски семестар`,
    ]);
  });

  it("shows a master's price only when the answer names it", () => {
    const url = 'https://payments.finki-hub.com/participation/';
    const participation = {
      items: [
        {
          amountNote: 'Се пресметува од бројот на кредити.',
          revenueCode: '723012',
          title: 'Партиципација',
          url,
          variants: [
            {
              amount: 55_350,
              label: 'Партиципација: Едногодишни магистерски студии',
              url: `${url}?choice=masters`,
            },
            {
              amount: 38_438,
              label: 'Партиципација: Двогодишни магистерски студии',
              url: `${url}?choice=masters-two-year`,
            },
          ],
        },
      ],
      payee: payments.payee,
      type: 'payments',
    };
    const [masters] = embedsOf(
      [participation],
      'Партиципацијата за двегодишни магистерски студии е 38.438 денари.',
    );
    const [mixed] = embedsOf(
      [participation],
      'Во државна квота партиципацијата е 6.150 денари, а за двогодишни магистерски студии 38.438 денари.',
    );
    const [others] = embedsOf(
      [participation],
      'Партиципацијата во државна квота е 6.150 денари.',
    );

    expect(masters?.url).toBe(`${url}?choice=masters-two-year`);
    expect(masters?.description).toContain(
      'Двогодишни магистерски студии: 38.438 ден.',
    );
    expect(masters?.description).not.toContain('кредити');
    // A state quota student must not get the master's order.
    expect(mixed?.url).toBe(url);
    expect(mixed?.description).toContain('Се пресметува од бројот на кредити.');
    expect(others?.url).toBe(url);
    expect(others?.description).toContain(
      'Се пресметува од бројот на кредити.',
    );
    expect(others?.description).not.toContain('магистерски');
  });

  const quotas = {
    amountNote: 'Се пресметува од бројот на кредити.',
    creditPrices: [
      ['Државна квота', 205, 'state'],
      ['Кофинансирање', 410, 'cofinanced'],
      ['Стручни студии за програмирање', 615, 'ssp'],
    ].map(([label, price, id]) => ({
      label: String(label),
      price: Number(price),
      url: `https://payments.finki-hub.com/participation/?choice=${String(id)}`,
    })),
    revenueCode: '723012',
    title: 'Партиципација',
    url: 'https://payments.finki-hub.com/participation/',
  };

  it.each([
    [
      'За **30 кредити** во државна квота, партиципацијата е **6.150 денари**.',
      '?choice=state&credits=30',
    ],
    [
      'Партиципацијата со кофинансирање за 24 кредити е 9.840 ден.',
      '?choice=cofinanced&credits=24',
    ],
    // Two kinds of study, two amounts, master's studies, or no amount.
    [
      'За 30 кредити партиципацијата е 6.150 денари во државна квота, а со кофинансирање е двојно повеќе.',
      '',
    ],
    [
      'Во државна квота партиципацијата е 6.150 денари за 30 кредити и 7.380 денари за 36 кредити.',
      '',
    ],
    [
      'Во државна квота партиципацијата за 30 кредити е 6.150 денари, а за магистерски 900 евра.',
      '',
    ],
    ['Партиципацијата во државна квота е 205 денари по кредит.', ''],
    ['Во државна квота партиципацијата е 205 денари за 1 кредит.', ''],
    [
      'За 30 или 36 кредити во државна квота партиципацијата е 6.150 или 7.380 денари.',
      '',
    ],
    [
      'За 30 ECTS во државна квота партиципацијата е 6.150 денари.',
      '?choice=state&credits=30',
    ],
  ])('opens participation on the quota and credits: %s', (answer, query) => {
    const [shown] = embedsOf(
      [{ items: [quotas], payee: payments.payee, type: 'payments' }],
      answer,
    );

    expect(shown?.url).toBe(`${quotas.url}${query}`);
    expect(shown?.description?.includes(quotas.amountNote)).toBe(query === '');
  });

  it('knows a fee by the first part of its name next to its price', () => {
    const fee = {
      items: [
        {
          amount: 100,
          revenueCode: '723019',
          title: 'Електронско запишување и заверување на семестар',
          url: 'https://payments.finki-hub.com/semester-enrollment/',
        },
      ],
      payee: payments.payee,
      type: 'payments',
    };

    expect(
      embedsOf([fee], 'Плаќаш 100 денари за електронско запишување.'),
    ).toHaveLength(1);
    expect(
      embedsOf([fee], 'Електронското запишување е во iKnow.'),
    ).toHaveLength(0);
  });

  const indexPage = 'https://payments.finki-hub.com/index/';
  const index = payment({
    amount: 300,
    title: 'Индекс',
    url: indexPage,
    variants: [
      {
        amount: 300,
        label: 'Индекс-продолжение',
        url: `${indexPage}?choice=extension`,
      },
      {
        amount: 1_500,
        label: 'Дупликат индекс',
        url: `${indexPage}?choice=duplicate`,
      },
    ],
  });

  test('opens the order on the variant the answer means', () => {
    const [card] = embedsOf([index], 'Дупликат индекс чини 1.500 денари.');

    expect(card?.url).toBe(`${indexPage}?choice=duplicate`);
    expect(card?.description).toBe(
      `Дупликат индекс: 1.500 ден.\nИндекс-продолжение: 300 ден.\n[Пополни уплатница](${indexPage}?choice=duplicate)`,
    );

    // Another wording leaves the choice to the student.
    expect(
      embedsOf([index], 'За изгубен индекс се плаќа 1.500 денари.')[0]?.url,
    ).toBe(indexPage);
  });

  test('never chooses a variant that any mention of the fee names', () => {
    const page = 'https://payments.finki-hub.com/study-freeze/';
    const freeze = payment({
      amount: 2_000,
      title: 'Мирување на студиите',
      url: page,
      variants: [
        { amount: 2_000, label: 'Мирување', url: `${page}?choice=freeze` },
        {
          amount: 2_000,
          label: 'Продолжување по мирување',
          url: `${page}?choice=resume`,
        },
      ],
    });

    expect(
      embedsOf(
        [freeze],
        'При враќање на студиите по мирување се плаќа такса.',
      )[0]?.url,
    ).toBe(page);
  });

  test('takes only a number of denars for a price', () => {
    const [card] = embedsOf(
      [index],
      'Дупликат индекс се бара во рок од 300 дена.',
    );

    expect(card?.url).toBe(`${indexPage}?choice=duplicate`);
  });

  test('takes both numbers of "300 или 1.500 денари" for prices', () => {
    const [card] = embedsOf(
      [index],
      'Дупликат индекс чини 300 или **1.500** денари.',
    );

    expect(card?.url).toBe(indexPage);
  });

  test('reads a price written as "300 ден." beside the fee', () => {
    expect(embedsOf([index], 'Нов индекс: 300 ден.')).toHaveLength(1);
    expect(embedsOf([index], 'Треба 300 ден. за индекс.')).toHaveLength(1);
  });

  test('needs the words of a fee together, or its price', () => {
    const papers = payment({
      amount: 6_200,
      title: 'Документи по дипломирање',
      url: 'https://payments.finki-hub.com/graduation/',
    });

    expect(
      embedsOf(
        [papers, index],
        'Понеси индекс.\n- оригинал диплома;\n- препораки и други документи.',
      ),
    ).toHaveLength(0);
    expect(
      embedsOf(
        [papers],
        'По дипломирањето се плаќа такса.\nДокументите чинат 6.200 денари.',
      ),
    ).toHaveLength(1);
  });

  test('leaves the variants nobody asked about to the order page', () => {
    const [card] = embedsOf(
      [
        payment({
          title: 'Друга уплата кон ФИНКИ',
          url: 'https://payments.finki-hub.com/other-finki/',
          variants: [
            { label: 'Внесете сами' },
            { amount: 3_000, label: 'Испишување' },
            { amount: 1_500, label: 'Промена на изборен предмет' },
            { amount: 2_000, label: 'Комисиско полагање испит' },
          ],
        }),
      ],
      'Испишувањето чини 3.000 денари.',
    );

    expect(card?.description).toContain('Испишување: 3.000 ден.');
    expect(card?.description).toContain('Други можности на уплатницата: 2');
    expect(card?.description).not.toContain('Комисиско');
    expect(card?.description).not.toContain('Внесете сами');
  });

  test('adds the price per item to the variants', () => {
    const [card] = embedsOf(
      [
        payment({
          amount: 2_000,
          perItem: '200 ден. × Број на признаени испити',
          title: 'Промена на студиска програма',
          url: 'https://payments.finki-hub.com/program-change/',
          variants: [
            { amount: 2_000, label: 'Од иста акредитација' },
            { amount: 3_000, label: 'Од понова акредитација' },
          ],
        }),
      ],
      'Промената на студиска програма се плаќа.',
    );

    expect(card?.description).toContain(
      'Од иста акредитација: 2.000 ден.\nОд понова акредитација: 3.000 ден.\n+ 200 ден. × Број на признаени испити',
    );
  });

  const examSessions = {
    items: [
      {
        ends: '2027-02-12',
        session: '2026/2027 Јануари',
        starts: '2027-01-18',
      },
      {
        ends: '2027-07-02',
        session: '2026/2027 Јуни',
        starts: '2027-06-02',
        url: 'https://data.finki-hub.com/exam-sessions/2026-2027-juni',
      },
    ],
    type: 'examSessions',
  };

  test('shows the published schedules of the sessions the answer dates', () => {
    const answer =
      'Јануарската почнува на 18 јануари, а јунската на 02.06.2027.';
    const [june, ...others] = embedsOf([examSessions], answer);

    expect(others).toHaveLength(0);
    expect(june?.title).toBe('2026/2027 Јуни');
    expect(june?.url).toBe(examSessions.items[1]?.url);
    expect(june?.description).toContain('[Распоред на испитите]');
    expect(
      embedsOf([examSessions], `${answer} ${examSessions.items[1]?.url ?? ''}`),
    ).toHaveLength(0);
    expect(
      embedsOf([examSessions], 'Минатата сесија траеше до 12.02.2026.'),
    ).toHaveLength(0);
  });

  const exams = {
    items: [
      { date: '2027-01-25', session: '2026/2027 Јануари', title: 'Дискретна' },
      {
        buildings: ['ТМФ'],
        date: '2027-01-20',
        ends: '15:00',
        rooms: '315, 117',
        session: '2026/2027 Јануари',
        starts: '12:00',
        title: 'Математика 3',
      },
      { date: '2020-01-20', session: '2019/2020 Јануари', title: 'Дискретна' },
    ],
    type: 'exams',
  };

  test('shows the coming exams the answer dates in one card', () => {
    const [card, ...others] = embedsOf(
      [exams],
      'Дискретна е на 25.01.2027, а Математика 3 на 20 јануари.',
    );

    expect(others).toHaveLength(0);
    expect(card?.title).toBe('Испити');
    expect(card?.description).toBe(
      [
        '2026/2027 Јануари',
        '**Математика 3**\n20.01.2027 · 12:00–15:00 · <t:1800442800:R>\n315, 117 · ТМФ',
        '**Дискретна**\n25.01.2027',
      ].join('\n\n'),
    );
  });

  test('groups the exams of a program, mandatory ones first', () => {
    const [january] = exams.items;
    const [card] = embedsOf(
      [
        {
          items: [
            { ...january, date: '2027-01-20', mandatory: false },
            { ...january, mandatory: true, title: 'Алгоритми' },
          ],
          type: 'exams',
        },
      ],
      'Дискретна е на 20.01.2027, а Алгоритми на 25.01.2027.',
    );

    expect(card?.description).toBe(
      [
        '2026/2027 Јануари',
        '### Задолжителни',
        '**Алгоритми**\n25.01.2027',
        '### Изборни',
        '**Дискретна**\n20.01.2027',
      ].join('\n\n'),
    );
  });

  test('names the session of each exam when they differ', () => {
    const [january] = exams.items;
    const [card] = embedsOf(
      [
        {
          items: [
            january,
            { ...january, date: '2027-06-10', session: '2026/2027 Јуни' },
          ],
          type: 'exams',
        },
      ],
      'Дискретна е на 25.01.2027 и на 10.06.2027.',
    );

    expect(card?.description).toBe(
      [
        '**Дискретна**\n25.01.2027\n2026/2027 Јануари',
        '**Дискретна**\n10.06.2027\n2026/2027 Јуни',
      ].join('\n\n'),
    );
  });

  test('shows an exam only when the answer means it', () => {
    const [longer] = embedsOf(
      [
        {
          items: ['Статистика', 'Веројатност и статистика'].map((title) => ({
            date: '2027-01-20',
            session: 'Јануари',
            title,
          })),
          type: 'exams',
        },
      ],
      'Веројатност и статистика е на 20.01.2027.',
    );
    expect(longer?.description).toBe(
      'Јануари\n\n**Веројатност и статистика**\n20.01.2027',
    );
    expect(
      embedsOf(
        [
          {
            items: [
              {
                courses: ['Калкулус', 'Математика 1'],
                date: '2027-01-20',
                session: 'Јануари',
                title: 'Калкулус/ Математика 1',
              },
            ],
            type: 'exams',
          },
        ],
        'Математика 1 е на 20.01.2027.',
      ),
    ).toHaveLength(1);
    expect(embedsOf([exams], 'На 20.01.2027 има испит.')).toHaveLength(0);
    expect(
      embedsOf([exams], 'На 20.01.2027 е.', 'кога е математика 3?'),
    ).toHaveLength(1);
    expect(
      embedsOf([{ ...exams, course: 'Математика 3' }], 'На 20.01.2027 е.'),
    ).toHaveLength(1);
    expect(embedsOf([exams], 'Дискретна беше на 20.01.2020.')).toHaveLength(0);
  });
});

describe('showing cards', () => {
  test('shows the cards on the answer itself', async () => {
    const { edited, message } = answerMessage('Види https://finki.ukim.mk/a');
    const send = vi.fn<(embeds: EmbedBuilder[]) => Promise<Message>>();

    const shown = await showCards({
      embeds: cardsFor(),
      message: message as unknown as Message,
      send,
    });

    expect(shown).toStrictEqual({ answer: edited, cards: [] });
    expect(message.edit).toHaveBeenCalledWith(
      expect.objectContaining({
        content: 'Види <https://finki.ukim.mk/a>',
        flags: [],
      }),
    );
    expect(send).not.toHaveBeenCalled();
  });

  test('sends the cards apart when the answer has no room', async () => {
    const { message } = answerMessage(`${'а'.repeat(1_999)} https://x.mk`);
    const cards = { id: 'cards' } as Message;
    const send = vi.fn<(embeds: EmbedBuilder[]) => Promise<Message>>(
      async () => cards,
    );

    const shown = await showCards({
      embeds: cardsFor(),
      message: message as unknown as Message,
      send,
    });

    expect(shown.cards).toStrictEqual([cards]);
    expect(message.edit).not.toHaveBeenCalled();
  });

  test('leaves the answer as it is when the cards cannot be shown', async () => {
    const { message } = answerMessage('Јоксимоски');
    message.edit.mockRejectedValueOnce(new Error('Missing Permissions'));
    const send = vi.fn<(embeds: EmbedBuilder[]) => Promise<Message>>(
      async () => {
        throw new Error('Missing Permissions');
      },
    );

    const shown = await showCards({
      embeds: cardsFor(),
      message: message as unknown as Message,
      send,
    });

    expect(shown).toStrictEqual({ answer: message, cards: [] });
    expect(send).toHaveBeenCalledOnce();
  });
});

describe('course channels on the card', () => {
  test('mentions the course channels with the role that opens them', () => {
    const [card] = embedsOf(
      [
        {
          ...course,
          discord: [
            {
              chat: 'https://discord.com/channels/810997107376914444/811008319862734889',
              materials:
                'https://discord.com/channels/810997107376914444/811362148764483594',
              role: 'ОС',
            },
            { chat: 'https://discord.com/channels/1/2', role: 'Друг' },
          ],
        },
      ],
      'ОС има канал на серверот.',
    );

    expect(card?.fields).toContainEqual({
      name: 'Канал',
      value: '<#811008319862734889> <#811362148764483594> (Улога: ОС)',
    });
  });
});

test('an answer that names a course only in English brings its card', () => {
  const embeds = embedsOf(
    [{ ...course, nameEn: 'Operating Systems' }],
    'Operating Systems is worth 6 credits.',
  );

  expect(embeds).toHaveLength(1);
});
