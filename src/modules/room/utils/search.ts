import { findEntries, suggestEntries } from '@/common/utils/entrySearch.js';
import { normalize } from '@/common/utils/words.js';
import { getClassroom, getRooms } from '@/modules/room/utils/data.js';

const WHITESPACE = /\s+/u;
const DIGIT = /\d/u;
const NUMBER = /\d[\d.-]*/gu;
const NUMBER_PART = /[\d.-]/u;
const MAX_NEAREST = 5;

// By its type, by its name in the timetable, and by the number in its name.
const getRoomEntries = () =>
  getRooms().map((room) => ({
    content: [
      room.type,
      getClassroom(room) ?? '',
      ...(room.name.match(NUMBER) ?? []),
    ].join(' '),
    name: `${room.name} (${room.location})`,
  }));

// Whether a number is in the text as a whole one: 200 is in 200аб, but not in
// 2001, and 1 is in Б1, but not in Б2.1.
const hasNumber = (text: string, number: string) => {
  for (
    let start = text.indexOf(number);
    start !== -1;
    start = text.indexOf(number, start + 1)
  ) {
    const before = text.charAt(start - 1);
    const after = text.charAt(start + number.length);

    if (!NUMBER_PART.test(before) && !NUMBER_PART.test(after)) {
      return true;
    }
  }

  return false;
};

export const suggestRooms = (text: string) =>
  suggestEntries(getRoomEntries(), text);

// A room with another number is another room, however close the numbers are.
export const getClosestRoom = (text: string): null | string => {
  const numbers = normalize(text)
    .split(WHITESPACE)
    .filter((word) => DIGIT.test(word));
  const entries = getRoomEntries().filter(({ content, name }) =>
    numbers.every((number) =>
      hasNumber(normalize(`${name} ${content}`), number),
    ),
  );
  const [closest] = findEntries(entries, text).toSorted(
    (a, b) => a.length - b.length,
  );
  const suggested = suggestEntries(entries, text);

  return closest ?? (suggested.length === 1 ? (suggested[0] ?? null) : null);
};

export const getNearestRooms = (text: string) =>
  suggestRooms(text).slice(0, MAX_NEAREST);
