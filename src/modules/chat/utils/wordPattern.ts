const WORD_END = String.raw`(?!\p{Letter})`;

// Finds any of the words or, unless `whole`, any word they start. For lists of
// words in several languages.
export const wordPattern = (words: readonly string[], whole = false): RegExp =>
  // eslint-disable-next-line security/detect-non-literal-regexp -- only lists written in the code.
  new RegExp(
    String.raw`(?<!\p{Letter})(?:${words.join('|')})${whole ? WORD_END : ''}`,
    'iu',
  );
