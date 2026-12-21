const LINK = /https?:\/\/[^\s<>()[\]"'`*“”„«»]+/gu;
const TRAILING_PUNCTUATION = new Set(['!', ',', '.', ':', ';', '?', '_']);
const CREDITS = /(?<![\d,.])(?<count>\d+)\s*(?:ЕКТС|кредит)/giu;
const SEMESTER =
  /(?<![\d,.])(?<before>\d+)\.?\s*семестар|семестар\s*(?<after>\d+)(?!\d|[,.]\d)/giu;

const withoutTrailingPunctuation = (url: string): string => {
  let end = url.length;
  while (end > 0 && TRAILING_PUNCTUATION.has(url.charAt(end - 1))) {
    end -= 1;
  }
  return url.slice(0, end);
};

// One address however it is written: encoded or not, with or without a
// closing slash.
const normalizeLink = (url: string): string => {
  const trimmed = withoutTrailingPunctuation(url);
  try {
    const href = decodeURI(new URL(trimmed).href);
    return href.endsWith('/') ? href.slice(0, -1) : href;
  } catch {
    return trimmed;
  }
};

// What the answer above the cards already says, so a card does not repeat it.
export type AnswerFacts = {
  hasLink: (url: string) => boolean;
  statesCredits: (credits: number) => boolean;
  statesSemester: (semester: number) => boolean;
};

export const answerFacts = (answer: string): AnswerFacts => {
  const links = new Set(
    answer.matchAll(LINK).map((match) => normalizeLink(match[0])),
  );

  return {
    hasLink: (url) => links.has(normalizeLink(url)),
    statesCredits: (credits) =>
      answer
        .matchAll(CREDITS)
        .some((match) => match.groups?.['count'] === String(credits)),
    statesSemester: (semester) =>
      answer
        .matchAll(SEMESTER)
        .some(
          (match) =>
            (match.groups?.['before'] ?? match.groups?.['after']) ===
            String(semester),
        ),
  };
};
