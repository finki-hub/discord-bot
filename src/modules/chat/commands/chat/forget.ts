import {
  type ChatInputCommandInteraction,
  MessageFlags,
  SlashCommandBuilder,
} from 'discord.js';

import { forgetComponents } from '@/modules/chat/commands/button/chatForget.js';
import {
  commandDescriptions,
  commandResponses,
} from '@/translations/commands.js';
import { localizations } from '@/translations/dictionaries.js';

export const name = 'forget';

export const data = new SlashCommandBuilder()
  .setName(name)
  .setDescription(commandDescriptions[name])
  .setDescriptionLocalizations(
    localizations((t) => t.commandDescriptions[name]),
  );

// Deleting cannot be undone, so the command only asks; the button deletes.
export const execute = async (interaction: ChatInputCommandInteraction) => {
  await interaction.reply({
    components: forgetComponents(),
    content: commandResponses.chatHistoryDeleteConfirm,
    flags: MessageFlags.Ephemeral,
  });
};
