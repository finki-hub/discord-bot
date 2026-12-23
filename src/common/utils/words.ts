// Cyrillic letters with one plain Latin letter each, so that everybody's way of
// writing them ends up the same.
const LATIN: Record<string, string> = {
  а: 'a',
  б: 'b',
  в: 'v',
  г: 'g',
  д: 'd',
  е: 'e',
  ж: 'z',
  з: 'z',
  ѕ: 'z',
  и: 'i',
  ј: 'j',
  к: 'k',
  л: 'l',
  љ: 'l',
  м: 'm',
  н: 'n',
  њ: 'n',
  о: 'o',
  п: 'p',
  р: 'r',
  с: 's',
  т: 't',
  у: 'u',
  ф: 'f',
  х: 'h',
  ц: 'c',
  ч: 'c',
  џ: 'z',
  ш: 's',
};

const ACCENTS = /\p{Mark}/gu;
const CYRILLIC = /\p{Script=Cyrillic}/gu;
const DZ = /dzh?/gu;
// The second letter of a pair that stands for one: zh, ch, sh, gj, kj, lj, nj.
const DIGRAPH = /(?<=[cszgkln])[hj](?=[aeiou]|\b)/gu;
const NOT_WORD = /[^\p{Letter}\p{Number}]+/u;

// The letters with accents (ѓ, ќ, č) fall apart into a letter and an accent.
export const normalize = (text: string) =>
  text
    .toLowerCase()
    .normalize('NFD')
    .replaceAll(ACCENTS, '')
    .replaceAll(CYRILLIC, (letter) => LATIN[letter] ?? letter)
    .replaceAll('w', 'v')
    .replaceAll(DZ, 'z')
    .replaceAll(DIGRAPH, '');

export const toWords = (normalized: string) =>
  normalized.split(NOT_WORD).filter((word) => word !== '');

const MIN_SHARED_START = 5;
const MIN_SHARED_SHARE = 0.8;
// A shorter start counts too when little follows it: after a whole word (смер,
// смерови), or in both words (сесија, сесии).
const MIN_SHORT_START = 4;
const MAX_ENDING = 3;
const MAX_BOTH_ENDINGS = 2;

const sharedStart = (a: string, b: string) => {
  let length = 0;

  while (length < a.length && a[length] === b[length]) {
    length++;
  }

  return length;
};

// The same word, but for its ending.
export const isSameWord = (a: string, b: string) => {
  if (a === b) {
    return true;
  }

  const shared = sharedStart(a, b);
  const shorter = Math.min(a.length, b.length);
  const longer = Math.max(a.length, b.length);

  return (
    (shared >= MIN_SHARED_START && shared >= shorter * MIN_SHARED_SHARE) ||
    (shared >= MIN_SHORT_START &&
      longer - shared <= (shared === shorter ? MAX_ENDING : MAX_BOTH_ENDINGS))
  );
};

const typosAllowed = (length: number) => {
  if (length < 5) {
    return 0;
  }

  return length < 8 ? 1 : 2;
};

// How many letters have to be added, removed or changed.
const distance = (a: string, b: string) => {
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);

  for (const [row, letter] of Array.from(a).entries()) {
    const current = [row + 1];

    for (const [column, other] of Array.from(b).entries()) {
      current.push(
        Math.min(
          (previous[column + 1] ?? 0) + 1,
          (current[column] ?? 0) + 1,
          (previous[column] ?? 0) + (letter === other ? 0 : 1),
        ),
      );
    }

    previous = current;
  }

  return previous.at(-1) ?? 0;
};

// Other words can be as close (оценување, менување), but they rarely start with
// the same letter.
export const isMistypedWord = (a: string, b: string) => {
  const allowed = typosAllowed(Math.min(a.length, b.length));

  return (
    b.startsWith(a.slice(0, 1)) &&
    Math.abs(a.length - b.length) <= allowed &&
    distance(a, b) <= allowed
  );
};

const MIN_NAME_LENGTH = 5;
const MIN_NAME_START = 3;

// Other people's names can be as close (Милев, Мишев), so only one typo counts,
// and not at the start.
export const isMistypedName = (a: string, b: string) =>
  Math.min(a.length, b.length) >= MIN_NAME_LENGTH &&
  sharedStart(a, b) >= MIN_NAME_START &&
  distance(a, b) <= 1;
