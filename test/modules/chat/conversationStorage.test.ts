import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

import { logger } from '@/common/logger/index.js';
import { shouldDeferCommand } from '@/core/commands/interactionHandlerUtils.js';
import { execute as forget } from '@/modules/chat/commands/button/chatForget.js';
import { execute as askToForget } from '@/modules/chat/commands/chat/forget.js';
import { SendPromptOptionsSchema } from '@/modules/chat/schemas/Chat.js';
import { ChatApiError } from '@/modules/chat/schemas/Credentials.js';
import {
  forgetConversations,
  getConversationHistory,
  registerConversation,
} from '@/modules/chat/utils/conversation.js';
import { interactionDiscordContext } from '@/modules/chat/utils/discordContext.js';
import {
  forgetFeedbackContexts,
  getFeedbackContext,
  rememberFeedbackContext,
} from '@/modules/chat/utils/feedback.js';
import { clearChatUserCache } from '@/modules/chat/utils/identity.js';
import {
  deleteChatHistory,
  sendPrompt,
} from '@/modules/chat/utils/requests.js';
import {
  commandErrors,
  commandResponseFunctions,
  commandResponses,
} from '@/translations/commands.js';

import {
  fakeButton,
  fakeInteraction,
  type InteractionState,
  jsonResponse,
  requestUrl,
} from './interactionFixture.js';

const USER_ID = '00000000-0000-4000-8000-000000000011';
const DISCORD_ID = 'storage-test-user';

describe('Discord conversation storage', () => {
  test('transforms Discord fields and omits absent context', () => {
    const options = SendPromptOptionsSchema.parse({
      discordContext: { channelId: '2', guildId: '1', messageId: '3' },
      prompt: 'question',
      userId: USER_ID,
    });
    expect(options.discord_context).toEqual({
      channel_id: '2',
      guild_id: '1',
      message_id: '3',
    });
    expect(
      SendPromptOptionsSchema.parse({ prompt: 'question', userId: USER_ID }),
    ).not.toHaveProperty('discord_context');
  });

  test('context-menu commands use the target message, never the interaction ID', () => {
    const { interaction } = fakeInteraction('prompt', '', DISCORD_ID);
    Object.assign(interaction, {
      id: 'interaction',
      targetId: 'message',
      isMessageContextMenuCommand: () => true,
    });
    expect(interactionDiscordContext(interaction).messageId).toBe('message');
  });
});

const originalLoggerSilent = logger.silent;
const requests: Array<{
  method?: string | undefined;
  url: URL;
  headers: Headers;
  body?: unknown;
}> = [];

beforeEach(() => {
  requests.length = 0;
  logger.silent = true;
  clearChatUserCache(DISCORD_ID);
  vi.stubEnv('CHATBOT_URL', 'https://chatbot.invalid');
  vi.stubEnv('API_KEY', 'test-api-key');
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>(async (input, init) => {
      const url = requestUrl(input);
      requests.push({
        method: init?.method,
        url,
        headers: new Headers(init?.headers),
        body: init?.body,
      });
      if (url.pathname === '/chat/state/users') {
        return jsonResponse({
          id: USER_ID,
          provider: 'discord',
          provider_subject: DISCORD_ID,
        });
      }
      return jsonResponse({ deleted_conversations: 3, deleted_feedback: 1 });
    }),
  );
});

afterEach(() => {
  logger.silent = originalLoggerSilent;
  forgetConversations(DISCORD_ID);
  forgetConversations('other-user');
  forgetFeedbackContexts(DISCORD_ID);
  forgetFeedbackContexts('other-user');
});

test('authenticates the DELETE and validates returned counts', async () => {
  await expect(deleteChatHistory(USER_ID)).resolves.toEqual({
    deleted_conversations: 3,
    deleted_feedback: 1,
  });
  expect(requests[0]?.url.href).toBe(
    `https://chatbot.invalid/chat/state/users/${USER_ID}/history`,
  );
  expect(requests[0]?.method).toBe('DELETE');
  expect(requests[0]?.headers.get('x-api-key')).toBe('test-api-key');
});

test('real prompt transport sends the stable ID header and Discord context body', async () => {
  const fetchMock = vi.fn<typeof fetch>(async (_input, init) => {
    expect(new Headers(init?.headers).get('X-Conversation-Id')).toBe(
      'stable-id',
    );
    expect(new Headers(init?.headers).get('x-api-key')).toBe('test-api-key');
    expect(JSON.parse(init?.body as string)).toMatchObject({
      discord_context: { channel_id: 'channel', message_id: 'message' },
    });
    return new Response(
      'event: token\ndata: {"text":"answer"}\n\nevent: done\ndata: {}\n\n',
      { headers: { 'x-response-id': 'response' } },
    );
  });
  vi.stubGlobal('fetch', fetchMock);
  const options = SendPromptOptionsSchema.parse({
    discordContext: { channelId: 'channel', messageId: 'message' },
    prompt: 'question',
    userId: USER_ID,
  });
  await expect(
    sendPrompt(
      options,
      { conversationId: 'stable-id', discordUserId: DISCORD_ID },
      async () => {},
    ),
  ).resolves.toBe('response');
  expect(fetchMock).toHaveBeenCalledOnce();
});

const expectRetryOffered = (state: InteractionState) => {
  expect(state.calls.map(({ kind }) => kind)).toEqual(['update', 'edit']);
  expect(state.calls[1]?.payload).toMatchObject({
    content: commandErrors.chatHistoryDeleteFailed,
  });
  expect(JSON.stringify(state.calls[1])).toContain('"custom_id":"chatForget"');
};

test('the command only asks, privately, and deletes nothing', async () => {
  const fetchMock = vi.fn<typeof fetch>();
  vi.stubGlobal('fetch', fetchMock);
  const { interaction, state } = fakeInteraction('forget', '', DISCORD_ID);
  await askToForget(interaction);
  expect(fetchMock).not.toHaveBeenCalled();
  expect(state.calls).toHaveLength(1);
  expect(state.calls[0]).toMatchObject({
    kind: 'reply',
    payload: {
      content: commandResponses.chatHistoryDeleteConfirm,
      flags: 64,
    },
  });
  expect(JSON.stringify(state.calls[0])).toContain('"custom_id":"chatForget"');
});

test('forget privately resolves caller identity and clears only their caches', async () => {
  registerConversation(
    ['owned', 'owned-split'],
    [{ content: 'secret', role: 'user' }],
    { userId: DISCORD_ID },
  );
  registerConversation(['other'], [{ content: 'other', role: 'user' }], {
    userId: 'other-user',
  });
  rememberFeedbackContext('owned-response', {
    answer: 'secret',
    userId: DISCORD_ID,
  });
  rememberFeedbackContext('other-response', {
    answer: 'other',
    userId: 'other-user',
  });
  const { interaction, state } = fakeButton('chatForget', DISCORD_ID);
  expect(shouldDeferCommand('chatForget')).toBe(false);
  await forget(interaction);
  expect(state.calls).toEqual([
    {
      kind: 'update',
      payload: {
        components: [],
        content: commandResponses.chatHistoryDeleting,
      },
    },
    {
      kind: 'edit',
      payload: commandResponseFunctions.chatHistoryDeleted(3, 1),
    },
  ]);
  expect(requests.map(({ method, url }) => [method, url.pathname])).toEqual([
    ['POST', '/chat/state/users'],
    ['DELETE', `/chat/state/users/${USER_ID}/history`],
  ]);
  expect(JSON.parse(String(requests[0]?.body))).toMatchObject({
    provider: 'discord',
    provider_subject: DISCORD_ID,
  });
  expect(getConversationHistory('owned')).toBeUndefined();
  expect(getConversationHistory('owned-split')).toBeUndefined();
  expect(getFeedbackContext('owned-response')).toBeUndefined();
  expect(getConversationHistory('other')).toHaveLength(1);
  expect(getFeedbackContext('other-response')?.answer).toBe('other');
});

test.each(['http', 'network', 'invalid-response'])(
  'forget reports %s failure privately without success',
  async (failure) => {
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>(async (input) => {
        if (requestUrl(input).pathname === '/chat/state/users') {
          return jsonResponse({
            id: USER_ID,
            provider: 'discord',
            provider_subject: DISCORD_ID,
          });
        }
        if (failure === 'network')
          throw new TypeError('PRIVATE_NETWORK_DETAIL');
        return failure === 'http'
          ? Response.json({ detail: 'PRIVATE_DETAIL' }, { status: 500 })
          : jsonResponse({});
      }),
    );
    const { interaction, state } = fakeButton('chatForget', DISCORD_ID);
    await forget(interaction);
    expectRetryOffered(state);
    expect(JSON.stringify(state.calls)).not.toContain('PRIVATE');
  },
);

test('identity failure never requests deletion and keeps the reply private', async () => {
  const fetchMock = vi.fn<typeof fetch>(async () =>
    Response.json({ detail: 'private' }, { status: 503 }),
  );
  vi.stubGlobal('fetch', fetchMock);
  const { interaction, state } = fakeButton('chatForget', DISCORD_ID);
  await forget(interaction);
  expect(fetchMock).toHaveBeenCalledOnce();
  expectRetryOffered(state);
});

test('missing configuration fails safely without a request', async () => {
  vi.stubEnv('CHATBOT_URL', undefined);
  await expect(deleteChatHistory(USER_ID)).rejects.toBeInstanceOf(ChatApiError);
  expect(requests).toHaveLength(0);
  expect(fetch).not.toHaveBeenCalled();
});

test('missing authentication never issues a deletion request', async () => {
  vi.stubEnv('API_KEY', undefined);
  await expect(deleteChatHistory(USER_ID)).rejects.toBeInstanceOf(ChatApiError);
  expect(requests).toHaveLength(0);
  expect(fetch).not.toHaveBeenCalled();
});
