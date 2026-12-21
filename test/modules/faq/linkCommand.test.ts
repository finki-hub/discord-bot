import type { ChatInputCommandInteraction } from 'discord.js';

import { describe, expect, test, vi } from 'vitest';

import {
  componentTextLength,
  MAX_COMPONENT_TEXT_LENGTH,
} from '@/common/utils/limits.js';
import { execute } from '@/modules/faq/commands/chat/link.js';

vi.mock('@/modules/faq/utils/search.js', () => ({
  getClosestLink: async () => ({
    description: `@everyone ${'а'.repeat(5_000)}`,
    name: 'Распоред',
    url: 'finki.ukim.mk',
  }),
}));

describe('the link command', () => {
  test('fits a long link with the user line and pings only that user', async () => {
    type Reply = {
      allowedMentions: { parse: string[]; users?: string[] };
      components: Array<{ toJSON: () => object }>;
    };
    const editReply = vi.fn<(reply: Reply) => Promise<void>>();

    await execute({
      editReply,
      options: {
        getString: () => 'распоред',
        getUser: () => ({ id: '123456789012345678' }),
      },
    } as unknown as ChatInputCommandInteraction);

    const reply = editReply.mock.calls[0]?.[0];
    const lengths = reply?.components.map((component) =>
      componentTextLength(component.toJSON()),
    );

    expect(lengths).toHaveLength(2);
    expect(
      lengths?.reduce((total, length) => total + length, 0),
    ).toBeLessThanOrEqual(MAX_COMPONENT_TEXT_LENGTH);
    expect(reply?.allowedMentions).toMatchObject({
      parse: [],
      users: ['123456789012345678'],
    });
  });
});
