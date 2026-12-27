import {
  type ChatInputCommandInteraction,
  MessageFlags,
  SlashCommandBuilder,
} from 'discord.js';

import { userOption } from '@/common/commands/chat.js';
import { getMentionComponent } from '@/common/components/mention.js';
import { recordResult } from '@/common/services/interactionResult.js';
import { allowedMentions } from '@/common/utils/messages.js';
import { getCalendarComponent } from '@/modules/calendar/components/components.js';
import { getCalendar } from '@/modules/calendar/utils/data.js';
import { commandDescriptions, commandErrors } from '@/translations/commands.js';
import { localizations } from '@/translations/dictionaries.js';

export const name = 'calendar';

export const data = new SlashCommandBuilder()
  .setName(name)
  .setDescription(commandDescriptions[name])
  .setDescriptionLocalizations(
    localizations((t) => t.commandDescriptions[name]),
  )
  .addUserOption(userOption);

export const execute = async (interaction: ChatInputCommandInteraction) => {
  const user = interaction.options.getUser('user');
  const events = getCalendar();

  if (events === null) {
    recordResult(interaction, { outcome: 'unavailable' });
    await interaction.editReply(commandErrors.dataFetchFailed);

    return;
  }

  await interaction.editReply({
    ...allowedMentions(user ? [user.id] : []),
    components: [
      ...(user ? [getMentionComponent(user)] : []),
      getCalendarComponent(events),
    ],
    flags: MessageFlags.IsComponentsV2,
  });
};
