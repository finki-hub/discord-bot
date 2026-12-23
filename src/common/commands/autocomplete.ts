import {
  type SearchEntry,
  searchRank,
  toQuery,
} from '@/common/utils/searchRank.js';

// Discord caps choice names and string values at 100 characters. Values are
// truncated rather than dropped because the current callers resolve a
// selection through fuzzy search, so a prefix still identifies the entry.
const MAX_CHOICE_NAME_LENGTH = 100;
const MAX_CHOICE_VALUE_LENGTH = 100;
const MAX_CHOICES = 25;
const ELLIPSIS = '…';

const toChoice = (value: string) => ({
  name:
    value.length > MAX_CHOICE_NAME_LENGTH
      ? `${value.slice(0, MAX_CHOICE_NAME_LENGTH - 1).trimEnd()}${ELLIPSIS}`
      : value,
  value: value.slice(0, MAX_CHOICE_VALUE_LENGTH),
});

// The best matches first, and equally good ones in the order of the options.
export const createAutocompleteOptions = (
  options: SearchEntry[],
  term: string,
) => {
  const query = toQuery(term);
  const matches = options
    .flatMap(([key, value]) => {
      const rank = searchRank(key, query);

      return rank === null ? [] : { rank, value };
    })
    .toSorted((a, b) => a.rank - b.rank);
  const choices = new Map<string, ReturnType<typeof toChoice>>();

  for (const { value } of matches) {
    const choice = toChoice(value);

    if (!choices.has(choice.value)) {
      choices.set(choice.value, choice);
    }

    if (choices.size === MAX_CHOICES) {
      break;
    }
  }

  return choices.values().toArray();
};
