import {
  type ActionRowBuilder,
  type ButtonBuilder,
  type ButtonInteraction,
  ComponentType,
  type Message,
} from 'discord.js';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

import type * as Reply from '@/modules/chat/utils/reply.js';

import { shouldDeferCommand } from '@/core/commands/interactionHandlerUtils.js';
import { execute, name } from '@/modules/chat/commands/button/chatFollowUp.js';
import { registerConversation } from '@/modules/chat/utils/conversation.js';
import { buildFeedbackRow } from '@/modules/chat/utils/feedback.js';
import {
  attachFollowUps,
  buildFollowUpRows,
  FOLLOW_UP_BUTTON_ID,
} from '@/modules/chat/utils/followUp.js';
import { forgetChatUser } from '@/modules/chat/utils/privacy.js';
import { continueConversation } from '@/modules/chat/utils/reply.js';
import { commandErrors, commandResponses } from '@/translations/commands.js';

vi.mock('@/modules/chat/utils/reply.js', async (original) => ({
  ...(await original<typeof Reply>()),
  continueConversation: vi.fn<() => Promise<boolean>>(async () => true),
}));
vi.mock('@/configuration/environment.js', async (original) => ({
  ...(await original<object>()),
  getApiKey: () => 'key',
  getChatbotUrl: () => 'http://chat.test',
}));

const QUESTION = 'Колку чини презапишување?';
const OPTIONS = {
  answer: 'Одговор',
  conversationId: '11111111-1111-4111-8111-111111111111',
  inferenceModel: 'model',
  question: 'Прашање',
  userId: '00000000-0000-4000-8000-000000000099',
};

const sentRow = (row: ActionRowBuilder<ButtonBuilder>) => ({
  components: row.components.map(({ data }) => ({
    customId: 'custom_id' in data ? data.custom_id : null,
  })),
  type: ComponentType.ActionRow,
});
const feedback = sentRow(buildFeedbackRow('response', '42'));
const followUps = buildFollowUpRows([QUESTION, 'Друго?'], '42').map((row) =>
  sentRow(row),
);

const press = async (userId: string, messageId = 'answer') => {
  const editReply = vi.fn<(options: unknown) => Promise<void>>(async () => {});
  const refused = vi.fn<(options: { content: string }) => Promise<void>>(
    async () => {},
  );
  const asked = { id: 'asked' };
  const post = vi.fn<(options: { content: string }) => Promise<unknown>>(
    async () => asked,
  );
  const interaction = {
    component: { label: QUESTION },
    deferUpdate: async () => {},
    editReply,
    fetchReply: async () => ({ components: [feedback, ...followUps] }),
    message: {
      channel: { isThread: () => false },
      channelId: 'channel',
      components: [feedback, ...followUps],
      id: messageId,
      reply: post,
    },
    reply: refused,
    user: { id: userId },
  } as unknown as ButtonInteraction;

  await Promise.all([
    execute(interaction, ['0', '42']),
    execute(interaction, ['0', '42']),
  ]);
  return { asked, editReply, post, refused };
};

const respondWith = (suggestions: string[]) => {
  const request = vi.fn<typeof fetch>(async () =>
    Response.json({ suggestions }),
  );
  vi.stubGlobal('fetch', request);
  return request;
};

const answerMessage = () => {
  const edit = vi.fn<(options: { components: unknown[] }) => Promise<void>>(
    async () => {},
  );
  const message = {
    components: [],
    // Rated while the questions were being written.
    fetch: async () => ({ components: [feedback], edit }),
  } as unknown as Message;
  return { edit, message };
};

beforeEach(() => {
  vi.clearAllMocks();
  registerConversation(['answer'], [{ content: 'Прашање', role: 'user' }]);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

test('the buttons lead to their handler, which acknowledges by itself', () => {
  expect(name).toBe(FOLLOW_UP_BUTTON_ID);
  expect(shouldDeferCommand(name)).toBe(false);
});

test('leaves out a question longer than a button label', () => {
  expect(buildFollowUpRows(['а'.repeat(81), QUESTION], '42')).toHaveLength(1);
});

test('adds the questions under the current feedback buttons', async () => {
  const request = respondWith([QUESTION]);
  const { edit, message } = answerMessage();

  await attachFollowUps(message, '42', OPTIONS);

  expect(request.mock.calls[0]?.[0]).toBe('http://chat.test/chat/suggestions');
  const components = edit.mock.calls[0]?.[0].components;
  expect(components).toHaveLength(2);
  expect(components?.[0]).toBe(feedback);
});

test('leaves the answer alone when there are no questions', async () => {
  respondWith([]);
  const { edit, message } = answerMessage();

  await attachFollowUps(message, '42', OPTIONS);

  expect(edit).not.toHaveBeenCalled();
});

test('asks the pressed question once and removes the questions', async () => {
  const { asked, editReply, post } = await press('42');

  expect(editReply).toHaveBeenCalledExactlyOnceWith({ components: [feedback] });
  expect(post).toHaveBeenCalledOnce();
  expect(post.mock.calls[0]?.[0].content).toContain(QUESTION);
  expect(continueConversation).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({
      heading: `-# <@42>: ${QUESTION}`,
      message: asked,
      prompt: QUESTION,
    }),
  );
});

test('offers the questions again when the pressed one gets no answer', async () => {
  vi.mocked(continueConversation).mockResolvedValueOnce(false);

  const { editReply } = await press('42');

  expect(editReply).toHaveBeenCalledTimes(2);
  expect(editReply).toHaveBeenLastCalledWith({
    components: [feedback, ...followUps],
  });
});

test('only the asker can press a question', async () => {
  const { refused } = await press('7');

  expect(refused.mock.calls[0]?.[0].content).toBe(
    commandErrors.followUpNotYours,
  );
  expect(continueConversation).not.toHaveBeenCalled();
});

test('says when the conversation is no longer known', async () => {
  const { refused } = await press('42', 'old-answer');

  expect(refused.mock.calls[0]?.[0].content).toBe(
    commandResponses.chatConversationLost,
  );
  expect(continueConversation).not.toHaveBeenCalled();
});

test('leaves the questions in place when the pressed one cannot be posted', async () => {
  const editReply = vi.fn<(options: unknown) => Promise<void>>(async () => {});
  const interaction = {
    component: { label: QUESTION },
    deferUpdate: async () => {},
    editReply,
    message: {
      channel: { isThread: () => false },
      channelId: 'channel',
      id: 'answer',
      reply: async () => {
        throw new Error('Missing Permissions');
      },
    },
    user: { id: '42' },
  } as unknown as ButtonInteraction;

  await expect(execute(interaction, ['0', '42'])).rejects.toThrow(
    'Missing Permissions',
  );
  expect(editReply).not.toHaveBeenCalled();
});

test('asks nothing while the chats of the asker are being deleted', async () => {
  const deletion = Promise.withResolvers<undefined>();
  const deleting = forgetChatUser(
    '42',
    () => {},
    () => deletion.promise,
  );

  const { post, refused } = await press('42');

  expect(post).not.toHaveBeenCalled();
  expect(refused.mock.calls[0]?.[0].content).toBe(commandErrors.llmUnavailable);
  deletion.resolve(undefined);
  await deleting;
});
