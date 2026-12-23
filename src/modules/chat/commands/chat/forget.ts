import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  type ChatInputCommandInteraction,
  MessageFlags,
  SlashCommandBuilder,
} from 'discord.js';

import { name as confirmButtonId } from '@/modules/chat/commands/button/chatForget.js';
import {
  commandDescriptions,
  commandResponses,
} from '@/translations/commands.js';
import { labels } from '@/translations/labels.js';

export const name = 'forget';

export const data = new SlashCommandBuilder()
  .setName(name)
  .setDescription(commandDescriptions[name]);

// Deleting cannot be undone, so the command only asks; the button deletes.
export const execute = async (interaction: ChatInputCommandInteraction) => {
  await interaction.reply({
    components: [
      new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder()
          .setCustomId(confirmButtonId)
          .setLabel(labels.deleteChats)
          .setStyle(ButtonStyle.Danger),
      ),
    ],
    content: commandResponses.chatHistoryDeleteConfirm,
    flags: MessageFlags.Ephemeral,
  });
};
