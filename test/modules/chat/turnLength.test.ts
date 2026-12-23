import { describe, expect, it } from 'vitest';

import {
  MAX_TURN_LENGTH,
  SendPromptOptionsSchema,
} from '@/modules/chat/schemas/Chat.js';

const parse = (length: number) =>
  SendPromptOptionsSchema.safeParse({
    history: [{ content: 'a'.repeat(length), role: 'assistant' }],
    prompt: 'a'.repeat(length),
    userId: '018f0000-0000-7000-8000-000000000001',
  });

describe('chat turn length', () => {
  it('accepts the longest message Discord allows', () => {
    expect(parse(4_000).success).toBe(true);
    expect(parse(MAX_TURN_LENGTH + 1).success).toBe(false);
  });
});
