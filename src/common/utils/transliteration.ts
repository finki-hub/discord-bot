import type { SearchEntry } from './searchRank.js';

const transformations: Record<string, string[]> = {
  а: ['a'],
  А: ['A'],
  б: ['b'],
  Б: ['B'],
  в: ['v'],
  В: ['V'],
  г: ['g'],
  Г: ['G'],
  ѓ: ['g', 'gj'],
  Ѓ: ['G', 'GJ'],
  д: ['d'],
  Д: ['D'],
  е: ['e'],
  Е: ['E'],
  ж: ['z', 'zh'],
  Ж: ['Z', 'ZH'],
  з: ['z'],
  З: ['Z'],
  ѕ: ['z', 'dz'],
  Ѕ: ['Z', 'DZ'],
  и: ['i'],
  И: ['I'],
  ј: ['j'],
  Ј: ['J'],
  к: ['k'],
  К: ['K'],
  ќ: ['k', 'kj'],
  Ќ: ['K', 'KJ'],
  л: ['l'],
  Л: ['L'],
  љ: ['l', 'lj'],
  Љ: ['L', 'LJ'],
  м: ['m'],
  М: ['M'],
  н: ['n'],
  Н: ['N'],
  њ: ['n', 'nj'],
  Њ: ['N', 'NJ'],
  о: ['o'],
  О: ['O'],
  п: ['p'],
  П: ['P'],
  р: ['r'],
  Р: ['R'],
  с: ['s'],
  С: ['S'],
  т: ['t'],
  Т: ['T'],
  у: ['u'],
  У: ['U'],
  ф: ['f'],
  Ф: ['F'],
  х: ['h'],
  Х: ['H'],
  ц: ['c'],
  Ц: ['C'],
  ч: ['c', 'ch'],
  Ч: ['C', 'CH'],
  џ: ['d', 'dz', 'dzh', 'dj'],
  Џ: ['D', 'DZ', 'DZH', 'DJ'],
  ш: ['s', 'sh'],
  Ш: ['S', 'SH'],
};

const transform = (word: string) => {
  const suffixes = word.length === 1 ? [''] : transform(word.slice(1));

  const transformed: string[] = [];

  const firstCharacter = word.at(0);
  const letters =
    firstCharacter === undefined
      ? []
      : (transformations[firstCharacter] ?? [firstCharacter]);

  for (const letter of letters) {
    for (const suffix of suffixes) {
      transformed.push(letter + suffix);
    }
  }

  return transformed;
};

export const createTransliterationSearchMap = (options: string[]) => {
  const results: Record<string, string> = {};

  for (const option of options) {
    for (const transformedOption of transform(option)) {
      results[transformedOption] = option;
    }

    results[option] = option;
  }

  return results;
};

// Every way to write each entry's term. Unlike the map, it keeps the order and
// the entries that share a term.
export const transliterateEntries = (
  entries: readonly SearchEntry[],
): SearchEntry[] =>
  entries
    .filter(([term]) => term !== '')
    .flatMap(([term, value]) =>
      [...new Set([term, ...transform(term)])].map((written): SearchEntry => [
        written,
        value,
      ]),
    );
