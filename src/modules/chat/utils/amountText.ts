// Rewrites how English, Albanian and Turkish write prices and credits the way
// Macedonian does, "2,000 denars or 30 credits" as "2.000 денарs / 30 кредитs",
// so that one set of patterns reads them all.

const CONNECTORS =
  /(?<!\p{Letter})(?:and|deri në|dhe|ile|or|ose|to|ve|veya|ya da)(?!\p{Letter})/giu;
const CURRENCY_FIRST = /(?<!\p{Letter})mkd\s*(?<number>\d[\d.,]*)/giu;
const CURRENCY = /(?<!\p{Letter})(?:denar|mkd|den\.)/giu;
const CREDIT = /(?<!\p{Letter})(?:akts|credit|kredi)/giu;
// "2,000.50"; three digits after a comma are never decimals.
const ENGLISH_NUMBER =
  /(?<![\d.,])\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?(?!\d|,\d)/gu;

const macedonianNumber = (number: string): string => {
  const [whole = '', decimals] = number.split('.', 2);
  const grouped = whole.replaceAll(',', '.');

  return decimals === undefined ? grouped : `${grouped},${decimals}`;
};

export const amountText = (text: string): string =>
  text
    .replaceAll(CONNECTORS, '/')
    .replaceAll(CURRENCY_FIRST, '$<number> мкд')
    .replaceAll(CURRENCY, (word) => (word.endsWith('.') ? 'ден.' : 'денар'))
    .replaceAll(CREDIT, 'кредит')
    .replaceAll(ENGLISH_NUMBER, macedonianNumber);
