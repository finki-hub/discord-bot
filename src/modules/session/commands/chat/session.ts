import {
  type ChatInputCommandInteraction,
  SlashCommandBuilder,
} from 'discord.js';

import { logger } from '@/common/logger/index.js';
import { errorCategory } from '@/common/utils/safeError.js';
import { getUnpublishedComingSession } from '@/modules/session/utils/coming.js';
import { getSessions } from '@/modules/session/utils/data.js';
import { getClosestSession } from '@/modules/session/utils/search.js';
import {
  commandDescriptions,
  commandErrors,
  commandResponseFunctions,
} from '@/translations/commands.js';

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

  const content = user
    ? `${commandResponseFunctions.commandFor(user.id)}\n${fileUrl}`
    : fileUrl;

  await interaction.editReply({
    content,
  });

  // Added after the link, which should not wait for it.
  const coming = await getUnpublishedComingSession(
    chosen,
    Object.keys(getSessions()),
  );

  if (coming !== null) {
    try {
      await interaction.editReply({
        content: `${content}\n${commandResponseFunctions.sessionNotPublished(coming)}`,
      });
    } catch (error) {
      // The link is already there.
      logger.warn(`Failed adding the coming session (${errorCategory(error)})`);
    }
  }
};
