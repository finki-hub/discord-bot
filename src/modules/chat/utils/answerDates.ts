// The dates an answer writes, in any of the site's languages.

const MONTH_STEMS: ReadonlyArray<readonly string[]> = [
  ['јануари', 'january', 'jan', 'janar', 'ocak'],
  ['февруари', 'february', 'feb', 'shkurt', 'şubat'],
  ['март', 'march', 'mar', 'mars', 'mart'],
  ['април', 'april', 'apr', 'prill', 'nisan'],
  ['мај', 'may', 'maj', 'mayıs'],
  ['јуни', 'june', 'jun', 'qershor', 'haziran'],
  ['јули', 'july', 'jul', 'korrik', 'temmuz'],
  ['август', 'august', 'aug', 'gusht', 'ağustos'],
  ['септември', 'september', 'sep', 'sept', 'shtator', 'eylül'],
  ['октомври', 'october', 'oct', 'tetor', 'ekim'],
  ['ноември', 'november', 'nov', 'nëntor', 'kasım'],
  ['декември', 'december', 'dec', 'dhjetor', 'aralık'],
];

// Albanian and Turkish join endings to the name: "janarit", "Ocakta".
const ENDING = /(?:[dt][ae]n?|it|ut)$/u;

const MONTH_NUMBERS: ReadonlyMap<string, number> = new Map(
  MONTH_STEMS.flatMap((names, index) =>
    names.map((name) => [name, index + 1] as const),
  ),
);

const ENGLISH_MONTH =
  /^(?:Apr|Aug|Dec|Feb|Jan|Jul|Jun|Mar|May|Nov|Oct|Sep)[a-z]*$/u;
// "10 may register" is not a date.
const LOWERCASE_ENGLISH =
  /^(?:apr|dec|feb|jan|jul|july|jun|june|mar|march|may)$/u;

const monthOf = (word: string): number | undefined => {
  if (LOWERCASE_ENGLISH.test(word)) {
    return undefined;
  }

  const name = word.toLocaleLowerCase('mk');

  const stem = name.replace(ENDING, '');

  // "Marta" is a name and not "Mar" with an ending; "majit" is May.
  return (
    MONTH_NUMBERS.get(name) ??
    (stem === 'maj' || stem.length > 3 ? MONTH_NUMBERS.get(stem) : undefined)
  );
};

// 15.1.2027 or 15.01.
const NUMERIC_DATE =
  /(?<!\d)(?<day>\d{1,2})\.\s?(?<month>\d{1,2})\.(?:\s?(?<year>\d{4})(?!\d))?/gu;
const SLASH_DATE =
  /(?<!\d)(?<day>\d{1,2})\/(?<month>\d{1,2})\/(?<year>\d{4})(?!\d)/gu;
// 15 јануари 2027 or 15 janar.
const DAY_FIRST =
  /(?<!\d)(?<day>\d{1,2})\.?\s+(?<name>\p{Letter}{3,})(?:\.?,?\s(?<year>\d{4})(?!\d))?/gu;
// January 15, 2027, but not the "January 18" of "15 January 18:00".
const MONTH_FIRST =
  /(?<!\p{Letter}|\d\s)(?<name>[A-Z][a-z]{2,8})\.?\s(?<day>\d{1,2})(?![\d:]|\.\d)(?:,?\s(?<year>\d{4})(?!\d))?/gu;
// "15th January" and "the 15th of January" as "15 January".
const ORDINAL = /(?<=\d)(?:nd|rd|st|th)(?!\p{Letter})(?:\sof(?=\s))?/gu;

// The number of a list or the end of a sentence before "March 15".
const NUMBER_BEFORE_DATE =
  /(?<!\d)\d{1,2}\.(?=\s+[A-Z][a-z]{2,8}\.?\s\d{1,2}(?![\d:.]))/gu;

type AnswerDate = { day: string; index: number; year: string | undefined };

const dayKey = (day: string | undefined, month: number): string =>
  `${String(Number(day))}.${String(month)}`;

const numericDates = (answer: string, pattern: RegExp): AnswerDate[] =>
  answer
    .matchAll(pattern)
    .map(({ groups, index }) => ({
      day: dayKey(groups?.['day'], Number(groups?.['month'])),
      index,
      year: groups?.['year'],
    }))
    .toArray();

const writtenDates = (
  answer: string,
  pattern: RegExp,
  isMonth: (name: string) => boolean = () => true,
): AnswerDate[] => {
  const dates: AnswerDate[] = [];

  for (const { groups, index } of answer.matchAll(pattern)) {
    const name = groups?.['name'] ?? '';
    const month = isMonth(name) ? monthOf(name) : undefined;

    if (month !== undefined) {
      dates.push({
        day: dayKey(groups?.['day'], month),
        index,
        year: groups?.['year'],
      });
    }
  }

  return dates;
};

// Every date the answer writes, its day as "15.1".
export const answerDates = (answer: string): AnswerDate[] => {
  const text = answer
    .replaceAll(ORDINAL, '')
    .replaceAll(NUMBER_BEFORE_DATE, '');

  return [
    ...numericDates(text, NUMERIC_DATE),
    ...numericDates(text, SLASH_DATE),
    ...writtenDates(text, DAY_FIRST),
    ...writtenDates(text, MONTH_FIRST, (name) => ENGLISH_MONTH.test(name)),
  ];
};

// Where the answer writes the day; a date of another year is another day.
export const dayMentions = (
  dates: readonly AnswerDate[],
  isoDate: string,
): number[] => {
  const [year, month = 0, day] = isoDate.split('-').map(Number);
  const wanted = dayKey(String(day), month);

  return dates
    .filter(
      (written) =>
        written.day === wanted &&
        (written.year === undefined || written.year === String(year)),
    )
    .map(({ index }) => index);
};
