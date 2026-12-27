import type { ChatInputCommandInteraction } from 'discord.js';

import { beforeEach, expect, test, vi } from 'vitest';

import { runInGuildLanguage } from '@/configuration/bot/language.js';
import { execute } from '@/modules/admin/commands/chat/config.js';
import { currentLanguage } from '@/translations/language.js';

const file = vi.hoisted(() => ({ saved: new Map<string, unknown>() }));

vi.mock('@/common/logger/index.js', () => ({
  logger: {
    error: vi.fn<() => void>(),
    info: vi.fn<() => void>(),
    warn: vi.fn<() => void>(),
  },
}));

vi.mock('@/configuration/bot/file.js', () => ({
  ConfigFileError: class extends Error {},
  getConfig: async () => ({}),
  setConfig: async (config: Record<string, unknown>) => {
    file.saved = new Map(Object.entries(structuredClone(config)));

    return config;
  },
}));

const setLanguage = async (value: string) => {
  const editReply = vi.fn<(reply: string) => Promise<void>>();
  await execute({
    editReply,
    guild: { id: 'server' },
    options: {
      getString: (name: string) => (name === 'key' ? 'language' : value),
      getSubcommand: () => 'set',
    },
  } as unknown as ChatInputCommandInteraction);

  return String(editReply.mock.lastCall?.[0]);
};

const languageOf = (guildId?: string) =>
  runInGuildLanguage(guildId, async () => currentLanguage());

beforeEach(() => setLanguage('mk'));

test('a server and a direct message start in Macedonian', async () => {
  await expect(languageOf('another-server')).resolves.toBe('mk');
  await expect(languageOf()).resolves.toBe('mk');
});

test.each(['en', '"en"', ' en ', ' "en"'])(
  '/config sets the language from %s',
  async (value) => {
    await expect(setLanguage(value)).resolves.toContain('"language": "en"');
    expect(file.saved.get('server')).toMatchObject({ language: 'en' });
    await expect(languageOf('server')).resolves.toBe('en');
    await expect(languageOf('another-server')).resolves.toBe('mk');
  },
);

test('/config refuses a language the bot does not have', async () => {
  await expect(setLanguage('de')).resolves.toContain(
    'Дадената конфигурација не е валидна',
  );
  await expect(languageOf('server')).resolves.toBe('mk');
});
