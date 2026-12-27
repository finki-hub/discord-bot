import { expect, test } from 'vitest';

import {
  createAutocompleteOptions,
  toChoices,
} from '@/common/commands/autocomplete.js';

const MAX_CHOICE_LENGTH = 100;

test('filters, deduplicates, and maps to choices', () => {
  const options = createAutocompleteOptions(
    [
      ['Learnify', 'Learnify'],
      ['learnify', 'Learnify'],
      ['Архива', 'Архива'],
    ],
    'learn',
  );

  expect(options).toEqual([{ name: 'Learnify', value: 'Learnify' }]);
});

test('trims surrounding whitespace from the search term', () => {
  const options = createAutocompleteOptions(
    [
      ['Калкулус', 'Калкулус'],
      ['Архива', 'Архива'],
    ],
    '  калк  ',
  );

  expect(options).toEqual([{ name: 'Калкулус', value: 'Калкулус' }]);
});

test('keeps at most 25 choices', () => {
  const options = createAutocompleteOptions(
    Array.from({ length: 30 }, (_, index) => [
      `Question ${index}`,
      `Question ${index}`,
    ]),
    'question',
  );

  expect(options).toHaveLength(25);
});

test('truncates names and values that exceed the Discord limits', () => {
  const longName = `${'а'.repeat(99)} прашање што продолжува и понатаму`;

  const [option] = createAutocompleteOptions([[longName, longName]], 'прашање');

  expect(option?.name).toHaveLength(MAX_CHOICE_LENGTH);
  expect(option?.name.endsWith('…')).toBe(true);
  expect(option?.value).toHaveLength(MAX_CHOICE_LENGTH);
  expect(option?.value).toBe(longName.slice(0, MAX_CHOICE_LENGTH));
});

test('collapses choices that become identical after truncation', () => {
  const prefix = 'а'.repeat(MAX_CHOICE_LENGTH);
  const first = `${prefix} прв`;
  const second = `${prefix} втор`;

  const options = createAutocompleteOptions(
    [
      [first, first],
      [second, second],
    ],
    '',
  );

  expect(options).toHaveLength(1);
});

test('keeps names at the limit untouched', () => {
  const name = 'а'.repeat(MAX_CHOICE_LENGTH);

  const [option] = createAutocompleteOptions([[name, name]], '');

  expect(option).toEqual({ name, value: name });
});

test('puts the names that start with the term first', () => {
  const names = [
    'Инфраструктурно програмирање',
    'Напредно структурно програмирање',
    'Структурно програмирање',
  ];

  expect(
    createAutocompleteOptions(
      names.map((name) => [name, name]),
      'структурно',
    ).map(({ name }) => name),
  ).toEqual([names[2], names[1], names[0]]);
});

test('finds the words in any order', () => {
  expect(
    createAutocompleteOptions(
      [
        ['Александар Стојменски', 'Александар Стојменски'],
        ['Александар Тенев', 'Александар Тенев'],
      ],
      'стојменски александар',
    ),
  ).toEqual([
    { name: 'Александар Стојменски', value: 'Александар Стојменски' },
  ]);
});

test('keeps the order of equally good choices', () => {
  const names = ['2026/2027 Јуни', '2025/2026 Јуни', '2024/2025 Јуни'];

  expect(
    createAutocompleteOptions(
      names.map((name) => [name, name]),
      'јуни',
    ).map(({ name }) => name),
  ).toEqual(names);
});

test('shows a label for each value, and the value when labels repeat', () => {
  const labels: Record<string, string> = { а: 'Same', б: 'Same', в: 'Other' };

  expect(
    createAutocompleteOptions(
      [
        ['а', 'а'],
        ['б', 'б'],
        ['в', 'в'],
      ],
      '',
      (value) => labels[value] ?? value,
    ),
  ).toEqual([
    { name: 'Same', value: 'а' },
    { name: 'Same (б)', value: 'б' },
    { name: 'Other', value: 'в' },
  ]);
});

test('shows only the value when it does not fit after a repeated label', () => {
  const long = 'x'.repeat(98);

  expect(toChoices(['а', 'б'], () => long).map(({ name }) => name)).toEqual([
    long,
    'б',
  ]);
});

test('tells apart labels that are the same once shortened', () => {
  expect(
    toChoices(['а', 'б'], (value) => 'x'.repeat(120) + value).map(
      ({ name }) => name,
    ),
  ).toEqual([`${'x'.repeat(99)}…`, 'б']);
});
