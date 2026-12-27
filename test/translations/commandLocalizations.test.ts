import type {
  ContextMenuCommandBuilder,
  SlashCommandBuilder,
} from 'discord.js';

import { readdir } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, test } from 'vitest';

const COMMAND_FILE = /[/\\]commands[/\\](?:chat|context)[/\\]\w+\.ts$/u;
const CYRILLIC = /\p{Script=Cyrillic}/u;

type Described = {
  description?: string;
  description_localizations?: null | Record<string, string>;
  name: string;
  name_localizations?: null | Record<string, string>;
  options?: Described[];
};

const loadCommands = async () => {
  const modules = path.resolve('src/modules');
  const files = await readdir(modules, { recursive: true });

  return Promise.all(
    files
      .filter((file) => COMMAND_FILE.test(file))
      .map(async (file) => {
        const { data } = (await import(
          pathToFileURL(path.join(modules, file)).href
        )) as { data: ContextMenuCommandBuilder | SlashCommandBuilder };

        return data.toJSON() as Described;
      }),
  );
};

const withOptions = (command: Described): Described[] => [
  command,
  ...(command.options ?? []).flatMap((option) => withOptions(option)),
];

test('Discord shows every command in English and Turkish', async () => {
  const commands = await loadCommands();
  const parts = commands.flatMap((command) => withOptions(command));

  expect(commands.length).toBeGreaterThan(15);

  // The commands of the right-click menu have only a name.
  const localized = parts.map((part) => ({
    name: part.name,
    texts:
      part.description === undefined
        ? part.name_localizations
        : part.description_localizations,
  }));

  expect(
    localized.filter(
      ({ texts }) =>
        Object.keys(texts ?? {}).join(',') !== 'en-GB,en-US,tr' ||
        CYRILLIC.test(Object.values(texts ?? {}).join(' ')),
    ),
  ).toEqual([]);
});
