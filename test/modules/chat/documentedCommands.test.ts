import { expect, test } from 'vitest';

import { data as askCommand } from '@/modules/chat/commands/chat/ask.js';
import { data as forgetCommand } from '@/modules/chat/commands/chat/forget.js';
import { data as promptCommand } from '@/modules/chat/commands/chat/prompt.js';
import { data as promptContext } from '@/modules/chat/commands/context/prompt.js';
import { data as promptPrivateContext } from '@/modules/chat/commands/context/promptPrivate.js';

// The chat bot tells students about these commands from its own FAQs, „ФИНКИ Хаб
// чет-бот“ and „Разговори со чет-ботот“. Update both FAQs when this test changes.
test('keeps the commands that the FAQs about the bot describe', () => {
  const commands = [
    askCommand,
    forgetCommand,
    promptCommand,
    promptContext,
    promptPrivateContext,
  ];

  expect(commands.map(({ name }) => name)).toEqual([
    'ask',
    'forget',
    'prompt',
    'Одговори со ФИНКИ Хаб',
    'Одговори ми приватно',
  ]);
  expect(askCommand.options.map((option) => option.toJSON().name)).toContain(
    'private',
  );
});
