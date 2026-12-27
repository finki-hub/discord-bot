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

const toUniqueLabel = (label: string, value: string) => {
  const both = `${label} (${value})`;

  return both.length > MAX_CHOICE_NAME_LENGTH ? value : both;
};

type ToLabel = (value: string) => string;

// The first values that can be told apart, as many as fit. `toLabel` gives what
// to show for each; one that another choice already shows gets the value too, or
// only the value when both do not fit.
export const toChoices = (
  values: readonly string[],
  toLabel: ToLabel = (value) => value,
) => {
  const labels = new Set<string>();
  const choices = new Map<string, ReturnType<typeof toChoice>>();

  for (const value of values) {
    const label = toLabel(value);
    const shown = toChoice(value, label);
    const choice =
      label !== value && labels.has(shown.name)
        ? toChoice(value, toUniqueLabel(label, value))
        : shown;

    if (!choices.has(choice.value)) {
      labels.add(shown.name).add(choice.name);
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
