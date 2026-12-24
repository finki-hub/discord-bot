import { type SlashCommandUserOption } from 'discord.js';

import { optionDescriptions } from '@/translations/commands.js';

export const createChatCommandChoices = (choices: readonly string[]) =>
  choices.map((choice) => ({
    name: choice,
    value: choice,
  }));

// Whom the answer of a command is for.
export const userOption = (option: SlashCommandUserOption) =>
  option
    .setName('user')
    .setDescription(optionDescriptions.user)
    .setRequired(false);
