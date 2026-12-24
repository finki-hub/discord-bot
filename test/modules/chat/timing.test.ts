import type { Message } from 'discord.js';

import { afterEach, beforeEach, expect, test, vi } from 'vitest';

import { allowedMentions } from '@/common/utils/messages.js';
import { appendTimingFootnote } from '@/modules/chat/utils/timing.js';
import { commandResponses } from '@/translations/commands.js';

vi.mock('@/common/logger/index.js', () => ({
  logger: { warn: vi.fn<() => void>() },
}));

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(0);
});

afterEach(() => {
  vi.useRealTimers();
});

const options = {
  startedAt: 0,
  notice: commandResponses.chatStorageNotice,
};
const footnote = `\n-# ⏱ 0ms · ${commandResponses.chatStorageNotice}`;

test.each([0, 1])(
  'notice boundary overflow=%s never truncates the answer',
  async (overflow) => {
    const content = 'a'.repeat(2_000 - footnote.length + overflow);
    const edit = vi.fn<
      (value: { allowedMentions?: unknown; content: string }) => Promise<void>
    >(async () => {});
    const message = {
      fetch: async () => ({ content, edit }),
    } as unknown as Message;
    await expect(appendTimingFootnote(message, options)).resolves.toBe(
      overflow === 0,
    );
    expect(edit.mock.calls).toEqual(
      overflow === 0
        ? [[{ ...allowedMentions(), content: content + footnote }]]
        : [],
    );
  },
);

test.each([0, 1])(
  'hint boundary overflow=%s drops only the hint',
  async (overflow) => {
    const hint = commandResponses.chatReplyHint;
    const hintLine = `\n-# ${hint}`;
    const content = 'a'.repeat(
      2_000 - footnote.length - hintLine.length + overflow,
    );
    const edit = vi.fn<(value: { content: string }) => Promise<void>>(
      async () => {},
    );
    const message = {
      fetch: async () => ({ content, edit }),
    } as unknown as Message;

    await expect(
      appendTimingFootnote(message, { ...options, hint }),
    ).resolves.toBe(true);

    expect(edit.mock.calls[0]?.[0].content).toBe(
      content + footnote + (overflow === 0 ? hintLine : ''),
    );
  },
);

test('uses the supplied edit instead of re-fetching ephemeral messages', async () => {
  const edit = vi.fn<(message: Message, content: string) => Promise<void>>(
    async () => {},
  );
  const message = { content: 'answer' } as Message;

  await expect(
    appendTimingFootnote(message, { ...options, edit }),
  ).resolves.toBe(true);

  expect(edit).toHaveBeenCalledWith(message, `answer${footnote}`);
});

test('missing messages and failed edits request fallback instead of throwing', async () => {
  await expect(appendTimingFootnote(undefined, options)).resolves.toBe(false);
  const message = {
    fetch: async () => {
      throw new Error('unavailable');
    },
  } as unknown as Message;
  await expect(appendTimingFootnote(message, options)).resolves.toBe(false);
});
