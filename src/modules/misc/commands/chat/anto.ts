import {
  type ChatInputCommandInteraction,
  SlashCommandBuilder,
} from 'discord.js';

import { recordResult } from '@/common/services/interactionResult.js';
import { getRandomQuote } from '@/modules/misc/utils/data.js';
import { commandDescriptions, commandErrors } from '@/translations/commands.js';
import { localizations } from '@/translations/dictionaries.js';

export const name = 'anto';

export const data = new SlashCommandBuilder()
  .setName(name)
  .setDescription(commandDescriptions[name])
  .setDescriptionLocalizations(
    localizations((t) => t.commandDescriptions[name]),
  );

export const execute = (interaction: ChatInputCommandInteraction) => {
  const randomQuote = getRandomQuote();

  if (randomQuote === undefined) {
    recordResult(interaction, { outcome: 'unavailable' });
  }

  return interaction.editReply(randomQuote ?? commandErrors.dataFetchFailed);
};
