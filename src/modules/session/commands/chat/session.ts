import {
  type ChatInputCommandInteraction,
  MessageFlags,
  SlashCommandBuilder,
} from 'discord.js';

import { getMentionComponent } from '@/common/components/mention.js';
import { logger } from '@/common/logger/index.js';
import { allowedMentions } from '@/common/utils/messages.js';
import { errorCategory } from '@/common/utils/safeError.js';
import { getSessionComponent } from '@/modules/session/components/components.js';
import {
  type ComingSession,
  getUnpublishedComingSession,
} from '@/modules/session/utils/coming.js';
import { getSessions } from '@/modules/session/utils/data.js';
import { getClosestSession } from '@/modules/session/utils/search.js';
import { commandDescriptions, commandErrors } from '@/translations/commands.js';

export const name = 'session';

export const data = new SlashCommandBuilder()
  .setName(name)
  .setDescription(commandDescriptions[name])
  .addStringOption((option) =>
    option
      .setName('session')
      .setDescription('Сесија')
      .setRequired(true)
      .setAutocomplete(true),
  )
  .addUserOption((option) =>
    option.setName('user').setDescription('Корисник').setRequired(false),
  );

export const execute = async (interaction: ChatInputCommandInteraction) => {
  const session = interaction.options.getString('session', true);
  const user = interaction.options.getUser('user');

  const closestSession = getClosestSession(session);

  const information = Object.entries(getSessions()).find(
    ([key]) => key.toLowerCase() === closestSession?.toLowerCase(),
  );

  if (information === undefined) {
    await interaction.editReply(commandErrors.sessionNotFound);

    return;
  }

  const [chosen, fileUrl] = information;
  const reply = (unpublished: ComingSession | null) => ({
    ...allowedMentions(user ? [user.id] : []),
    components: [
      ...(user ? [getMentionComponent(user)] : []),
      getSessionComponent(chosen, fileUrl, unpublished),
    ],
    flags: MessageFlags.IsComponentsV2 as const,
  });

  await interaction.editReply(reply(null));

  // Added after the link, which should not wait for it.
  const coming = await getUnpublishedComingSession(
    chosen,
    Object.keys(getSessions()),
  );

  if (coming !== null) {
    try {
      await interaction.editReply(reply(coming));
    } catch (error) {
      // The link is already there.
      logger.warn(`Failed adding the coming session (${errorCategory(error)})`);
    }
  }
};
