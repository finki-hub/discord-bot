import { expect, test, vi } from 'vitest';

import { sessionDisplayName } from '@/modules/session/utils/names.js';
import {
  getClosestSession,
  getNearestSessions,
  suggestSessions,
} from '@/modules/session/utils/search.js';
import { withLanguage } from '@/translations/language.js';

const newestFirst = [
  '2026/2027 Зимски - Прв Колоквиум',
  '2025/2026 Септември',
  '2025/2026 Јуни',
  '2025/2026 Летен - Втор Колоквиум',
  '2025/2026 Летен - Прв Колоквиум',
  '2025/2026 Јануари',
  '2025/2026 Зимски - Втор Колоквиум',
  '2025/2026 Зимски - Прв Колоквиум',
  '2024/2025 Јуни',
  '2024/2025 Јануари',
];

vi.mock('@/modules/session/utils/data.js', () => ({
  getSessions: () => Object.fromEntries(newestFirst.map((name) => [name, ''])),
}));

test('suggests the newest sessions first, also when filtered', () => {
  expect(suggestSessions('')).toStrictEqual(newestFirst);
  expect(suggestSessions('Јануари')).toStrictEqual([
    '2025/2026 Јануари',
    '2024/2025 Јануари',
  ]);
});

test.each([
  ['2024/2025 Јуни', '2024/2025 Јуни'],
  ['прв колоквиум', '2026/2027 Зимски - Прв Колоквиум'],
  ['1 колоквиум', '2026/2027 Зимски - Прв Колоквиум'],
  ['2ри колоквиум', '2025/2026 Летен - Втор Колоквиум'],
  ['втори колоквиуми', '2025/2026 Летен - Втор Колоквиум'],
  ['втор колоквиум зимски', '2025/2026 Зимски - Втор Колоквиум'],
  ['јунска сесија', '2025/2026 Јуни'],
  ['januarska', '2025/2026 Јануари'],
  ['испит јануари 2026', '2025/2026 Јануари'],
  ['јуни 2025', '2024/2025 Јуни'],
  ['зимски 2025', '2025/2026 Зимски - Втор Колоквиум'],
])('opens for "%s" the session %s', (text, name) => {
  expect(getClosestSession(text)).toBe(name);
  expect(suggestSessions(text)[0]).toBe(name);
});

test('opens none for a session that is not there, but names the nearest', () => {
  expect(getClosestSession('јануари 2027')).toBeNull();
  expect(getNearestSessions('јануари 2027')).toContain('2025/2026 Јануари');
});

test.each([
  ['june', '2025/2026 Јуни'],
  ['January exam session', '2025/2026 Јануари'],
  ['Winter - First midterm', '2026/2027 Зимски - Прв Колоквиум'],
  ['Veror - Kolokuiumi i dytë', '2025/2026 Летен - Втор Колоквиум'],
  ['Eylül', '2025/2026 Септември'],
  ['Ocak sinav', '2025/2026 Јануари'],
  ['Wint', '2026/2027 Зимски - Прв Колоквиум'],
  ['Eyl', '2025/2026 Септември'],
  ['Shta', '2025/2026 Септември'],
  ['Ocak sınav dönemi', '2025/2026 Јануари'],
  ['Afati i provimeve Janar', '2025/2026 Јануари'],
  ['2025/2026 Bahar ara sınav', '2025/2026 Летен - Втор Колоквиум'],
])('opens for the translated "%s" the session %s', (text, name) => {
  expect(suggestSessions(text)[0]).toBe(name);
});

test.each([
  ['en', '2025/2026 Summer - First midterm'],
  ['mk', '2025/2026 Летен - Прв Колоквиум'],
  ['sq', '2025/2026 Veror - Kolokuiumi i parë'],
  ['tr', '2025/2026 Bahar - Birinci ara sınav'],
] as const)('shows a session in %s as %s', (language, shown) => {
  expect(
    withLanguage(language, () =>
      sessionDisplayName('2025/2026 Летен - Прв Колоквиум'),
    ),
  ).toBe(shown);
});
