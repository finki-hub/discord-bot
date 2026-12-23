import { describe, expect, test } from 'vitest';

import {
  findQuestion,
  nearestQuestions,
  suggestQuestions,
} from '@/modules/faq/utils/questionSearch.js';

const QUESTIONS = [
  ['Закаснет внес на оцена', 'Почекајте ја оцената.'],
  ['Запишување на семестар', 'Прво платете.'],
  ['Испитни сесии', 'Има и распоред на колоквиуми.'],
  ['Еразмус+ и студентска размена', 'Побарајте уверение.'],
  ['Плаќање на партиципација на рати', 'Школарината е во денари.'],
  ['Менување на акредитација', 'До рокот.'],
  ['Потврди и уверенија', 'Се вадат на шалтер.'],
  ['Промена на предмет', 'До рокот.'],
  ['Промена на студиска програма (смер)', 'До рокот.'],
  ['Стипендии од МОН', 'Има конкурс.'],
  ['Субвенциониран студентски оброк', 'Со картичка.'],
  ['Уплатница, ценовник и приходни шифри', 'Во табелата.'],
].map(([name = '', content = '']) => ({ content, name }));

test.each([
  ['its exact name', 'испитни сесии', 'Испитни сесии'],
  ['its number', 'испитна сесија', 'Испитни сесии'],
  ['another ending', 'стипендија', 'Стипендии од МОН'],
  ['another form of the word', 'запиши семестар', 'Запишување на семестар'],
  ['Latin letters', 'zapishuvanje semestar', 'Запишување на семестар'],
  ['Latin letters with accents', 'zapišuvanje', 'Запишување на семестар'],
  ['a typo', 'erasmus', 'Еразмус+ и студентска размена'],
  ['a synonym', 'менза', 'Субвенциониран студентски оброк'],
  ['a word close to another one', 'оценување', 'Закаснет внес на оцена'],
  ['a question', 'како да сменам смер?', 'Промена на студиска програма (смер)'],
])('finds a question by %s', (_, text, name) => {
  expect(findQuestion(QUESTIONS, text)).toBe(name);
});

test.each(['распоред', 'боледување', 'паркинг', 'предмет распоред', ' ', '+'])(
  'finds no question by "%s"',
  (text) => {
    expect(findQuestion(QUESTIONS, text)).toBeUndefined();
  },
);

describe('suggestQuestions', () => {
  test('puts the titles before the answers', () => {
    expect(suggestQuestions(QUESTIONS, 'уверение')).toStrictEqual([
      'Потврди и уверенија',
      'Еразмус+ и студентска размена',
    ]);
  });

  test('puts a similar word before one inside of another', () => {
    expect(suggestQuestions(QUESTIONS, 'цена')).toStrictEqual([
      'Уплатница, ценовник и приходни шифри',
      'Закаснет внес на оцена',
    ]);
  });

  test('matches a word while it is being typed', () => {
    expect(suggestQuestions(QUESTIONS, 'сти')).toStrictEqual([
      'Стипендии од МОН',
    ]);
  });

  test('has all questions in their order before anything is typed', () => {
    expect(suggestQuestions(QUESTIONS, '')).toStrictEqual(
      QUESTIONS.map(({ name }) => name),
    );
  });
});

test('names the nearest questions when only some words match', () => {
  expect(nearestQuestions(QUESTIONS, 'заостанати предмети', 5)).toStrictEqual([
    'Промена на предмет',
  ]);
});
