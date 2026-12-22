import { z } from 'zod';

import { logger } from '@/common/logger/index.js';

// Directus answers an empty value as null and a number as a number; the
// bot's records leave an empty value out and show numbers as text.
export const optionalText = z
  .string()
  .nullish()
  .transform((value) => {
    const text = value?.trim();

    return text === '' ? undefined : (text ?? undefined);
  });

export const optionalUrl = optionalText.pipe(z.url().optional());

export const optionalNumberText = z
  .number()
  .nullish()
  .transform((value) => value?.toString());

// The bad values already logged, since the same rows are read every hour.
const reportedValues = new Set<string>();

const reportInvalid = (field: string, row: string) => {
  const message = `Left out the invalid ${field} of ${row}`;
  if (reportedValues.has(message)) {
    return;
  }

  reportedValues.add(message);
  logger.warn(message);
};

// A row whose optional fields are left out when their value is not valid, so
// one bad value does not cost the whole collection.
export const rowWithoutInvalid = <Shape extends z.ZodRawShape>(
  label: string,
  row: z.ZodObject<Shape>,
  optionalFields: ReadonlyArray<keyof Shape & string>,
) =>
  z.preprocess((value) => {
    const fields = z.record(z.string(), z.unknown()).safeParse(value);
    const issues = row.safeParse(value).error?.issues ?? [];
    if (!fields.success || issues.length === 0) {
      return value;
    }

    const invalid = optionalFields.filter((field) =>
      issues.some(({ path }) => path[0] === field),
    );
    for (const field of invalid) {
      reportInvalid(field, `${label} ${String(fields.data['id'])}`);
    }

    return {
      ...fields.data,
      ...Object.fromEntries(invalid.map((field) => [field, null])),
    };
  }, row);
