/* eslint-disable camelcase -- API payload fields intentionally use snake_case before schema transformation */

import { z } from 'zod';

import { parseInstant } from '@/common/utils/temporal.js';

export const QuestionSchema = z
  .object({
    content: z.string(),
    created_at: z.string(),
    id: z.string(),
    links: z.record(z.string(), z.string()).nullable(),
    name: z.string(),
    updated_at: z.string(),
    user_id: z.string().nullable(),
  })
  .transform((data) => ({
    content: data.content,
    createdAt: parseInstant(data.created_at),
    id: data.id,
    links: data.links,
    name: data.name,
    updatedAt: parseInstant(data.updated_at),
    userId: data.user_id,
  }));

export const QuestionsSchema = z.array(QuestionSchema);

// What the search needs of a question.
export const SearchableQuestionsSchema = z.array(
  z.object({ content: z.string(), name: z.string() }),
);

export type Question = z.infer<typeof QuestionSchema>;

export type SearchableQuestion = z.infer<
  typeof SearchableQuestionsSchema
>[number];
