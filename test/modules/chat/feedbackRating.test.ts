import type { ButtonInteraction } from 'discord.js';

import { beforeEach, expect, test, vi } from 'vitest';

import { execute } from '@/modules/chat/commands/button/chatFeedback.js';
import { sendFeedback } from '@/modules/chat/utils/requests.js';

vi.mock('@/modules/chat/utils/identity.js', () => ({
  resolveChatUser: async () => ({}),
}));
vi.mock('@/modules/chat/utils/requests.js', () => ({
  sendFeedback: vi.fn<() => Promise<string>>(async () => 'recorded'),
}));

const RESPONSE = '11111111-1111-4111-8111-111111111111';

const rate = async (userId: string, action: string) => {
  const editReply = vi.fn<(options: unknown) => Promise<void>>(async () => {});
  const followUp = vi.fn<(options: unknown) => Promise<void>>(async () => {});

  await execute(
    {
      channelId: '1',
      deferUpdate: async () => {},
      editReply,
      followUp,
      guild: null,
      fetchReply: async () => ({ components: [] }),
      message: { id: '2' },
      user: { id: userId },
    } as unknown as ButtonInteraction,
    [action, RESPONSE, '42'],
  );

  return { editReply, reply: JSON.stringify(followUp.mock.calls) };
};

beforeEach(() => {
  vi.clearAllMocks();
});

test('shows the rating of the asker on the buttons', async () => {
  const { editReply } = await rate('42', 'like');

  expect(sendFeedback).toHaveBeenCalledOnce();
  expect(editReply).toHaveBeenCalledOnce();
});

test('records the rating of somebody else without showing it', async () => {
  const { editReply, reply } = await rate('7', 'dislike');

  expect(sendFeedback).toHaveBeenCalledWith(
    expect.objectContaining({ feedback_type: 'dislike', user_id: '7' }),
  );
  expect(editReply).not.toHaveBeenCalled();
  // The form for the reason is theirs, not the asker's.
  expect(reply).toContain(`chatFeedbackReason:${RESPONSE}:7`);
});
