import {
  ApplicationCommandType,
  ContextMenuCommandBuilder,
  type MessageContextMenuCommandInteraction,
} from 'discord.js';

import { contextCommandNames } from '@/translations/commands.js';
import { localizations } from '@/translations/dictionaries.js';

import { executePromptContext } from './prompt.js';

export const name = contextCommandNames.promptPrivate;

// A separate command keeps the public command's behavior unchanged.
// The context-menu handler defers with this before the command executes.
export const ephemeral = true;

export const data = new ContextMenuCommandBuilder()
  .setName(name)
  .setNameLocalizations(
    localizations((t) => t.contextCommandNames.promptPrivate),
  )
  .setType(ApplicationCommandType.Message);

export const execute = async (
  interaction: MessageContextMenuCommandInteraction,
) => {
  await executePromptContext(interaction, 'Prompt privately context command');
};
