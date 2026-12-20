import type { ChatInputCommandInteraction, Message } from 'discord.js';

import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

import type { StreamEvent } from '@/common/types/StreamEvent.js';

import { logger } from '@/common/logger/index.js';
import { registerConversation } from '@/modules/chat/utils/conversation.js';
import { clearChatUserCache } from '@/modules/chat/utils/identity.js';
import { handleChatMessage } from '@/modules/chat/utils/reply.js';
import {
  applyStreamEvent,
  invalidateModelCatalog,
  sendPrompt,
  type StreamAccumulator,
} from '@/modules/chat/utils/requests.js';
import { handlePromptWithStreaming } from '@/modules/chat/utils/streaming.js';

import { installFetchQueue, streamOptionsFor } from './streamFixture.js';

const USER_ID = '00000000-0000-4000-8000-000000000002';
const SEARCH = 'search_knowledge_base';
const DATA_LABEL = 'Пребарувам низ податоците на ФИНКИ';
const ANSWER_ID = /response-1$/u;

type Frame = readonly [event: string, data: unknown];

const sse = (frames: readonly Frame[]): string =>
  frames
    .map(
      ([event, data]) =>
        `event: ${event}\ndata: ${typeof data === 'string' ? data : JSON.stringify(data)}\n\n`,
    )
    .join('');

const sseResponse = (frames: readonly Frame[]): Response => {
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      // One chunk per frame so every event is drained (and rendered) on its own.
      for (const frame of frames) {
        controller.enqueue(new TextEncoder().encode(sse([frame])));
      }
      controller.close();
    },
  });

  return new Response(stream, {
    headers: {
      'content-type': 'text/event-stream',
      'x-response-id': 'response-1',
    },
    status: 200,
  });
};

const streamOptions = streamOptionsFor(USER_ID);

const contentOf = (payload: unknown): null | string =>
  typeof payload === 'object' &&
  payload !== null &&
  'content' in payload &&
  typeof payload.content === 'string'
    ? payload.content
    : null;

// The cards most recently shown, the message they went on and its new flags.
const attached: {
  embeds: unknown[];
  flags: unknown;
  messageId: null | string;
} = { embeds: [], flags: undefined, messageId: null };

const embedsOf = (payload: unknown): null | unknown[] =>
  typeof payload === 'object' &&
  payload !== null &&
  'embeds' in payload &&
  Array.isArray(payload.embeds)
    ? payload.embeds
    : null;

// Records a message that carries cards and returns it as the sent message.
const recordCards = (payload: unknown, messageId = 'cards-message-1') => {
  attached.embeds = embedsOf(payload) ?? [];
  attached.flags =
    typeof payload === 'object' && payload !== null && 'flags' in payload
      ? payload.flags
      : undefined;
  attached.messageId = messageId;
  return { id: messageId };
};

// A sent Discord message whose edits are recorded and visible to a re-fetch.
const fakeSentMessage = (id: string, contents: string[], initial: string) => {
  const sent = {
    content: initial,
    edit: async (payload: unknown) => {
      const content = contentOf(payload);
      if (content !== null) {
        sent.content = content;
        contents.push(content);
      }
      if (embedsOf(payload) !== null) {
        recordCards(payload, id);
      }
      return sent;
    },
    fetch: async () => sent,
    reply: async (payload: unknown) => recordCards(payload),
    id,
  };
  contents.push(initial);
  return sent;
};

const runInteraction = async (frames: readonly Frame[]) => {
  const contents: string[] = [];
  let sent: ReturnType<typeof fakeSentMessage> | undefined;
  const interaction = {
    channelId: 'channel-1',
    deferred: false,
    editReply: async (payload: unknown) => {
      if (sent !== undefined) {
        await sent.edit(payload);
      }
      return sent;
    },
    fetchReply: async () => sent,
    followUp: async (payload: unknown) =>
      embedsOf(payload) === null ? {} : recordCards(payload),
    guild: null,
    replied: false,
    reply: async (payload: unknown) => {
      interaction.replied = true;
      sent = fakeSentMessage(
        'interaction-response-1',
        contents,
        contentOf(payload) ?? '',
      );
    },
    user: { id: 'discord-user-1' },
  };

  installFetchQueue([sseResponse(frames)]);
  await handlePromptWithStreaming(
    interaction as unknown as ChatInputCommandInteraction,
    streamOptions,
    'test interaction',
  );
  return contents;
};

const runMessage = async (frames: readonly Frame[]) => {
  const contents: string[] = [];
  const message = {
    author: {
      avatarURL: () => null,
      bot: false,
      displayName: 'Test User',
      id: 'discord-user-1',
    },
    channel: {
      isSendable: () => true,
      isThread: () => false,
      sendTyping: async () => {},
    },
    channelId: 'channel-1',
    content: 'question',
    guild: null,
    reference: { messageId: 'tool-history-root' },
    reply: async (payload: unknown) =>
      fakeSentMessage('message-response-1', contents, contentOf(payload) ?? ''),
  } as unknown as Message;

  registerConversation(['tool-history-root'], []);
  installFetchQueue([
    Response.json({
      id: USER_ID,
      provider: 'discord',
      provider_subject: 'discord-user-1',
    }),
    Response.json({ models: [], source: 'test', version: 1 }),
    sseResponse(frames),
  ]);
  await handleChatMessage(message);
  return contents;
};

const answerPaths = [
  { name: 'interaction', run: runInteraction },
  { name: 'reply message', run: runMessage },
] as const;

const toolCall = (id: string, query: string): Frame => [
  'tool_call',
  { id, input: { query }, label: `Пребарувам: ${query}`, name: SEARCH },
];

const toolResult = (id: string, ok: boolean, summary: string): Frame => [
  'tool_result',
  { id, name: SEARCH, ok, summary },
];

const token = (text: string): Frame => ['token', { text }];

const dataQuery = (id: string): Frame => [
  'tool_call',
  {
    id,
    input: { sql: 'SELECT 1' },
    label: DATA_LABEL,
    name: 'query_data',
  },
];
const dataDone = (id: string, ok = true): Frame => [
  'tool_result',
  { id, name: 'query_data', ok, summary: ok ? '' : 'Алатката не успеа' },
];

const toolStatus: Frame = [
  'status',
  { label: 'Пребарувам…', state: 'searching', tool: SEARCH },
];

// The final answer before the timing footnote is appended to it.
const finalBody = (contents: string[]): string | undefined => {
  const last = contents.at(-1) ?? '';
  const footnote = last.indexOf('\n-# ⏱');
  return footnote === -1 ? last : last.slice(0, footnote);
};

const useStreamTestEnvironment = () => {
  const originalLoggerSilent = logger.silent;

  beforeEach(() => {
    logger.silent = true;
    const clock = { now: 0 };
    // Every Date.now() call is two seconds later, so no edit is throttled away.
    vi.spyOn(Date, 'now').mockImplementation(() => {
      clock.now += 2_000;
      return clock.now;
    });
    vi.stubEnv('CHATBOT_URL', 'https://chatbot.example');
    vi.stubEnv('API_KEY', 'test-key');
    invalidateModelCatalog(USER_ID);
    clearChatUserCache('discord-user-1');
  });

  afterEach(() => {
    invalidateModelCatalog(USER_ID);
    clearChatUserCache('discord-user-1');
    logger.silent = originalLoggerSilent;
  });
};

describe('tool call stream events', () => {
  useStreamTestEnvironment();

  test('parses tool events and ignores malformed ones', async () => {
    installFetchQueue([
      sseResponse([
        toolCall('call-1', 'упис'),
        ['tool_call', { label: 'no id', name: SEARCH }],
        ['tool_call', { id: 'call-2' }],
        ['tool_call', 'not json'],
        ['tool_call', { id: 'call-3', name: SEARCH }],
        toolResult('call-1', false, 'Грешка'),
        ['tool_result', { id: 'call-1', ok: 'yes' }],
        ['tool_result', { ok: true }],
      ]),
    ]);
    const events: StreamEvent[] = [];
    await sendPrompt(
      streamOptions,
      { conversationId: 'conversation-1', discordUserId: 'discord-user' },
      async (event) => {
        events.push(event);
      },
    );

    expect(events).toStrictEqual([
      {
        id: 'call-1',
        label: 'Пребарувам: упис',
        name: SEARCH,
        type: 'tool_call',
      },
      { id: 'call-3', label: SEARCH, name: SEARCH, type: 'tool_call' },
      {
        id: 'call-1',
        name: SEARCH,
        ok: false,
        summary: 'Грешка',
        type: 'tool_result',
      },
    ]);
  });

  test('saves text around tool calls as separate paragraphs', () => {
    const state: StreamAccumulator = {
      answer: '',
      errored: false,
    };

    for (const event of [
      { text: 'Ќе пребарам. ', type: 'token' },
      { id: 'a', label: 'Пребарувам: a', name: SEARCH, type: 'tool_call' },
      { id: 'a', name: SEARCH, ok: true, summary: '', type: 'tool_result' },
      { text: '\n', type: 'token' },
      { text: 'Одговор', type: 'token' },
      { text: ' тука.', type: 'token' },
    ] satisfies StreamEvent[]) {
      applyStreamEvent(state, event);
    }

    expect(state.answer).toBe('Ќе пребарам.\n\nОдговор тука.');
  });

  test('adds no paragraph break when a tool call precedes all text', () => {
    const state: StreamAccumulator = {
      answer: '',
      errored: false,
    };

    for (const event of [
      { id: 'a', label: 'Пребарувам: a', name: SEARCH, type: 'tool_call' },
      { text: 'Одговор', type: 'token' },
      { text: ' тука.', type: 'token' },
    ] satisfies StreamEvent[]) {
      applyStreamEvent(state, event);
    }

    expect(state.answer).toBe('Одговор тука.');
  });

  test.each(answerPaths)(
    'collapses repeated data steps into one counted line on the $name path',
    async ({ run }) => {
      const contents = await run([
        dataQuery('a'),
        dataDone('a'),
        dataQuery('b'),
        dataQuery('c'),
        dataDone('b'),
        dataDone('c', false),
        toolCall('d', 'рокови'),
        toolResult('d', true, ''),
        token('Одговор.'),
        ['done', {}],
      ]);

      expect(contents).toContain(`-# 🛠️ ${DATA_LABEL} ×3 · ⏳`);
      expect(contents).toContain(
        [
          `-# 🛠️ ${DATA_LABEL} ×3 · ⚠️ Алатката не успеа`,
          '-# 🔎 Пребарувам: рокови · ✅',
        ].join('\n'),
      );
      expect(finalBody(contents)).toBe('Одговор.');
    },
  );

  test.each(answerPaths)(
    'keeps text in order around parallel tool calls on the $name path',
    async ({ run }) => {
      const contents = await run([
        token('Ќе пребарам.'),
        toolStatus,
        toolCall('a', 'префрлување од друг универзитет'),
        toolCall('b', 'запишување втор циклус'),
        toolResult('b', true, 'Пронајдени извори: 4'),
        toolResult('a', false, 'Пребарувањето не успеа'),
        token('Меѓу пребарувања.'),
        toolCall('c', 'рокови'),
        toolStatus,
        toolResult('c', true, ''),
        token('Конечен одговор.'),
        ['done', {}],
      ]);

      expect(contents).toContain(
        [
          'Ќе пребарам.',
          '-# 🔎 Пребарувам: префрлување од друг универзитет · ⏳',
          '-# 🔎 Пребарувам: запишување втор циклус · ⏳',
        ].join('\n'),
      );
      expect(contents).toContain(
        [
          'Ќе пребарам.',
          '-# 🔎 Пребарувам: префрлување од друг универзитет · ⏳',
          '-# 🔎 Пребарувам: запишување втор циклус · ✅ Пронајдени извори: 4',
        ].join('\n'),
      );
      expect(contents).toContain(
        [
          'Ќе пребарам.',
          '-# 🔎 Пребарувам: префрлување од друг универзитет · ⚠️ Пребарувањето не успеа',
          '-# 🔎 Пребарувам: запишување втор циклус · ✅ Пронајдени извори: 4',
          'Меѓу пребарувања.',
          '-# 🔎 Пребарувам: рокови · ✅',
        ].join('\n'),
      );
      // Tool statuses never replace the steps once a tool call has been seen.
      const firstStep = contents.findIndex((content) => content.includes('⏳'));
      expect(firstStep).toBeGreaterThan(0);
      expect(
        contents
          .slice(firstStep)
          .some((content) => content.includes('Пребарувам…')),
      ).toBe(false);
      expect(finalBody(contents)).toBe(
        'Ќе пребарам.\n\nМеѓу пребарувања.\n\nКонечен одговор.',
      );
    },
  );

  test.each(answerPaths)(
    'restores pre-tool text hidden by an earlier tool status on the $name path',
    async ({ run }) => {
      const contents = await run([
        token('Прво ќе проверам.'),
        toolStatus,
        toolCall('a', 'испити'),
        toolResult('a', true, ''),
        token('Одговор.'),
        ['done', {}],
      ]);

      expect(contents).toContain('Пребарувам…');
      expect(finalBody(contents)).toBe('Прво ќе проверам.\n\nОдговор.');
    },
  );

  test.each(answerPaths)(
    'keeps the legacy status and reset behavior on the $name path',
    async ({ run }) => {
      const contents = await run([
        token('Преамбула'),
        toolStatus,
        ['reset', {}],
        token('Одговор.'),
        ['done', {}],
      ]);

      expect(contents).toContain('Пребарувам…');
      expect(finalBody(contents)).toBe('Одговор.');
      expect(contents.some((content) => content.includes('Преамбула\n'))).toBe(
        false,
      );
    },
  );
});

describe('answer cards', () => {
  useStreamTestEnvironment();

  test.each(answerPaths)(
    'shows cards on the $name answer for what it names',
    async ({ run }) => {
      attached.embeds = [];
      attached.messageId = null;
      const contents = await run([
        [
          'widget',
          {
            id: 'call-1',
            widget: {
              rooms: [{ floor: '0', name: 'Б2.2' }, { name: '138' }],
              type: 'rooms',
            },
          },
        ],
        ['widget', { id: 'call-2', widget: { type: 'unknown' } }],
        token(
          'Просторијата Б2.2 е во приземјето. Види https://finki.ukim.mk/b22.',
        ),
        ['done', {}],
      ]);

      expect(attached.messageId).toMatch(ANSWER_ID);
      // The edit lifts the flag that hides embeds and wraps the link instead.
      expect(attached.flags).toStrictEqual([]);
      expect(finalBody(contents)).toBe(
        'Просторијата Б2.2 е во приземјето. Види <https://finki.ukim.mk/b22>.',
      );
      expect(
        attached.embeds.map(
          (embed) => (embed as { data: { title?: string } }).data.title,
        ),
      ).toStrictEqual(['Б2.2']);
    },
  );

  test.each(answerPaths)(
    'shows no cards when the $name answer names nothing',
    async ({ run }) => {
      attached.embeds = [];
      attached.messageId = null;
      await run([
        [
          'widget',
          { id: 'call-1', widget: { rooms: [{ name: '138' }], type: 'rooms' } },
        ],
        token('Немам податок.'),
        ['done', {}],
      ]);

      expect(attached.messageId).toBeNull();
    },
  );
});
