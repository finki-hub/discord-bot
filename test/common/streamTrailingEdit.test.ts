import { type Message, MessageFlags } from 'discord.js';
import { setTimeout as delay } from 'node:timers/promises';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

import type { StreamEvent } from '@/common/types/StreamEvent.js';

import {
  safeStreamReplyToMessage,
  splitStreamMessage,
} from '@/common/utils/messages.js';

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

const fakeMessage = (contents: string[]) => {
  const sent = {
    content: '',
    edit: async (payload: { content: string }) => {
      sent.content = payload.content;
      contents.push(payload.content);
      return sent;
    },
  };
  return {
    reply: async (payload: { content: string }) => {
      sent.content = payload.content;
      contents.push(payload.content);
      return sent;
    },
  } as unknown as Message;
};

test('a tool step skipped by the edit throttle still appears while the search runs', async () => {
  const contents: string[] = [];
  const search = Promise.withResolvers<undefined>();

  const reply = safeStreamReplyToMessage(
    fakeMessage(contents),
    async (emit) => {
      const events: StreamEvent[] = [
        { text: 'Прво ќе проверам.', type: 'token' },
        {
          label: '🔍 Пребарувам…',
          tool: 'search_knowledge_base',
          type: 'status',
        },
        {
          id: 'a',
          label: 'Пребарувам: рок за упис',
          name: 'search_knowledge_base',
          type: 'tool_call',
        },
      ];
      for (const event of events) {
        await emit(event);
      }
      await search.promise;
      await emit({
        id: 'a',
        name: 'search_knowledge_base',
        ok: true,
        summary: '',
        type: 'tool_result',
      });
      await emit({ type: 'done' });
    },
  );

  await vi.advanceTimersByTimeAsync(400);
  expect(contents.at(-1)).toContain('-# 🔎 Пребарувам: рок за упис · ⏳');
  expect(contents.at(-1)).toContain('Прво ќе проверам.');

  search.resolve(undefined);
  await vi.runAllTimersAsync();
  await reply;
  expect(contents.at(-1)).toBe('Прво ќе проверам.');
});

test('an answer under a heading is written in the message itself', async () => {
  const contents: string[] = [];
  const reply = vi.fn<() => void>();
  const message = {
    edit: async ({ content }: { content: string }) => {
      contents.push(content);
      return message;
    },
    reply,
  } as unknown as Message;

  const sent = safeStreamReplyToMessage(
    message,
    async (emit) => {
      await emit({ label: 'Размислувам…', type: 'status' });
      await emit({ text: 'Одговор.', type: 'token' });
      await emit({ type: 'done' });
    },
    { heading: '-# <@42>: Прашање?' },
  );
  await vi.runAllTimersAsync();

  await expect(sent).resolves.toEqual([message]);
  expect(contents[0]).toBe('-# <@42>: Прашање?\nРазмислувам…');
  expect(contents.at(-1)).toBe('-# <@42>: Прашање?\nОдговор.');
  expect(reply).not.toHaveBeenCalled();
});

test('a long answer starts under its heading and fits the message limit', () => {
  const heading = '-# <@42>: Прашање?';
  const [first, second] = splitStreamMessage('збор '.repeat(500), heading);

  expect(first?.startsWith(`${heading}\nзбор збор`)).toBe(true);
  expect(first?.length).toBeLessThanOrEqual(2_000);
  expect(second?.startsWith('збор')).toBe(true);
});

test('no progress edit lands after the stream failed', async () => {
  const contents: string[] = [];
  const reply = safeStreamReplyToMessage(
    fakeMessage(contents),
    async (emit) => {
      await emit({ label: 'Размислувам…', type: 'status' });
      await emit({ text: 'мисла', type: 'thinking' });
      throw new Error('stream lost');
    },
  );

  await expect(reply).rejects.toThrow('stream lost');
  const shown = contents.length;
  await vi.runAllTimersAsync();
  expect(contents).toHaveLength(shown);
});

test('streamed messages never show link previews or allow mentions', async () => {
  const payloads: Array<{ allowedMentions?: unknown; flags?: unknown }> = [];
  const sent = {
    edit: async (payload: { allowedMentions?: unknown; flags?: unknown }) => {
      payloads.push(payload);
      return sent;
    },
  };
  const message = {
    reply: async (payload: { allowedMentions?: unknown; flags?: unknown }) => {
      payloads.push(payload);
      return sent;
    },
  } as unknown as Message;

  const reply = safeStreamReplyToMessage(message, async (emit) => {
    await emit({ text: 'Види https://finki.ukim.mk @everyone', type: 'token' });
    // Past the edit throttle, so the next token edits the sent message.
    await delay(2_000);
    await emit({ text: ' за повеќе.', type: 'token' });
    await emit({ type: 'done' });
  });
  await vi.runAllTimersAsync();
  await reply;

  expect(payloads.length).toBeGreaterThan(1);
  for (const payload of payloads) {
    expect(payload.flags).toBe(MessageFlags.SuppressEmbeds);
    expect(payload.allowedMentions).toEqual({
      parse: [],
      repliedUser: false,
    });
  }
});
