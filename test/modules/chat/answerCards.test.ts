import type { APIEmbed, EmbedBuilder, Message } from 'discord.js';

import { describe, expect, test, vi } from 'vitest';

import {
  answerCards,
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
        name: 'Консултации',
        value: '**четврток 3.12.** 12:00–14:00 · Б2.2',
      },
    ]);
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
    expect(card?.fields?.slice(0, 3)).toStrictEqual([
      { inline: true, name: 'Код', value: 'F23L2S017' },
      { inline: true, name: 'Семестар', value: '4 (летен)' },
      { inline: true, name: 'Кредити', value: '6 ЕКТС' },
    ]);
    expect(embedsOf([course], 'Види ос.')).toHaveLength(0);
  });

  test('adds the weekly topics to the course they belong to', () => {
    const [card] = embedsOf(
      [
        course,
        {
          code: 'F23L2S017',
          type: 'courseTopics',
          weeks: [
            { lecture: 'Вовед. Процеси', week: 1 },
            { exercise: 'UNIX команди', week: 2 },
          ],
        },
      ],
      'Оперативни системи ги учи процесите.',
    );

    expect(card?.fields?.at(-1)).toStrictEqual({
      name: 'Теми по недели',
      value: '**1.** Вовед. Процеси\n**2.** UNIX команди',
    });
  });

  test('shows only the announcements the answer links or names', () => {
    const cards = embedsOf(
      [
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
      ],
      'Види https://finki.ukim.mk/?p=2177 за повеќе. Лажен оглас.',
    );

    expect(cards.map((card) => card.title)).toStrictEqual([
      'Распоред за испити',
    ]);
  });

  test('shows a semester only when the answer gives one of its dates', () => {
    const semester = {
      semesters: [
        {
          end: '2027-01-15',
          kind: 'WINTER',
          start: '2026-09-21',
          year: '2026-2027',
        },
      ],
      type: 'semester',
    };

    expect(
      embedsOf([semester], 'Семестарот завршува на 15 јануари.')[0]?.title,
    ).toBe('Зимски семестар 2026/2027');
    expect(embedsOf([semester], 'Испитите се во јануари.')).toHaveLength(0);
  });

  test('shows the semester a question asks about by name', () => {
    const semesters = {
      semesters: [
        {
          end: '2027-01-15',
          kind: 'WINTER',
          start: '2026-10-01',
          year: '2026-2027',
        },
        {
          end: '2027-06-04',
          kind: 'SUMMER',
          start: '2027-02-15',
          year: '2026-2027',
        },
      ],
      type: 'semester',
    };
    const answer = 'Наставата завршува на 12 јануари 2027.';
    const titles = (question: string) =>
      embedsOf([semesters], answer, question).map((card) => card.title);

    expect(titles('Кога завршува зимскиот семестар?')).toStrictEqual([
      'Зимски семестар 2026/2027',
    ]);
    expect(titles('Koga pocnuva letniot semestar?')).toStrictEqual([
      'Летен семестар 2026/2027',
    ]);
    expect(titles('Кога е испитот по зимски предмети?')).toStrictEqual([]);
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
