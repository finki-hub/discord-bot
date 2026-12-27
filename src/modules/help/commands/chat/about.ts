import {
  type ChatInputCommandInteraction,
  MessageFlags,
  SlashCommandBuilder,
} from 'discord.js';

import { allowedMentions } from '@/common/utils/messages.js';
import { getAboutComponent } from '@/modules/help/components/components.js';
import { commandDescriptions } from '@/translations/commands.js';
import { localizations } from '@/translations/dictionaries.js';

export const name = 'about';

export const data = new SlashCommandBuilder()
  .setName(name)
  .setDescription(commandDescriptions[name])
  .setDescriptionLocalizations(
    localizations((t) => t.commandDescriptions[name]),
  );

export const execute = (interaction: ChatInputCommandInteraction) => {
  const component = getAboutComponent();
  // The card names its author, who is not to be pinged by every reader.
  return interaction.editReply({
    ...allowedMentions(),
    components: [component],
    flags: MessageFlags.IsComponentsV2,
  });
};
