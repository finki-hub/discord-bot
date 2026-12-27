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

const toChoice = (value: string, label: string) => ({
  name:
    label.length > MAX_CHOICE_NAME_LENGTH
      ? `${label.slice(0, MAX_CHOICE_NAME_LENGTH - 1).trimEnd()}${ELLIPSIS}`
      : label,
  value: value.slice(0, MAX_CHOICE_VALUE_LENGTH),
});

type ToLabel = (value: string) => string;

// The first values that can be told apart, as many as fit. `toLabel` gives what
// to show for each; one that another choice already shows gets the value too.
export const toChoices = (
  values: readonly string[],
  toLabel: ToLabel = (value) => value,
) => {
  const labels = new Set<string>();
  const choices = new Map<string, ReturnType<typeof toChoice>>();

  for (const value of values) {
    const label = toLabel(value);
    const choice = toChoice(
      value,
      label !== value && labels.has(label) ? `${label} (${value})` : label,
    );

    if (!choices.has(choice.value)) {
      labels.add(label);
      choices.set(choice.value, choice);
    }

    if (choices.size === MAX_CHOICES) {
      break;
    }
  }

  return choices.values().toArray();
};

// The best matches first, and equally good ones in the order of the options.
export const createAutocompleteOptions = (
  options: SearchEntry[],
  term: string,
  toLabel?: ToLabel,
) => {
  const query = toQuery(term);
  const matches = options
    .flatMap(([key, value]) => {
      const rank = searchRank(key, query);

      return rank === null ? [] : { rank, value };
    })
    .toSorted((a, b) => a.rank - b.rank);

  return toChoices(
    matches.map(({ value }) => value),
    toLabel,
  );
};
