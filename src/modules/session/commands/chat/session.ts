import {
  type ChatInputCommandInteraction,
  MessageFlags,
  SlashCommandBuilder,
} from 'discord.js';

import { userOption } from '@/common/commands/chat.js';
import { getMentionComponent } from '@/common/components/mention.js';
import {
  missingOutcome,
  recordResult,
} from '@/common/services/interactionResult.js';
import {
  allowedMentions,
  safeEphemeralReplyToInteraction,
} from '@/common/utils/messages.js';
import { getSessionComponent } from '@/modules/session/components/components.js';
import { getSessions } from '@/modules/session/utils/data.js';
import { sessionDisplayName } from '@/modules/session/utils/names.js';
import {
  getClosestSession,
  getNearestSessions,
} from '@/modules/session/utils/search.js';
import {
  commandDescriptions,
  commandErrorFunctions,
  commandErrors,
  optionDescriptions,
} from '@/translations/commands.js';
import { localizations } from '@/translations/dictionaries.js';

export const name = 'session';

export const data = new SlashCommandBuilder()
  .setName(name)
  .setDescription(commandDescriptions[name])
  .setDescriptionLocalizations(
    localizations((t) => t.commandDescriptions[name]),
  )
  .addStringOption((option) =>
    option
      .setName('session')
      .setDescription(optionDescriptions.session)
      .setDescriptionLocalizations(
        localizations((t) => t.optionDescriptions.session),
      )
      .setRequired(true)
      .setAutocomplete(true),
  )
  .addUserOption(userOption);

export const execute = async (interaction: ChatInputCommandInteraction) => {
  const session = interaction.options.getString('session', true);
  const user = interaction.options.getUser('user');

  const closestSession = getClosestSession(session);

  const information = Object.entries(getSessions()).find(
    ([key]) => key.toLowerCase() === closestSession?.toLowerCase(),
  );

  if (information === undefined) {
    recordResult(interaction, {
      outcome: missingOutcome(Object.keys(getSessions())),
    });
    await safeEphemeralReplyToInteraction(
      interaction,
      commandErrorFunctions.withNearest(
        commandErrors.sessionNotFound,
        getNearestSessions(session).map((nearest) =>
          sessionDisplayName(nearest),
        ),
      ),
    );

    return;
  }

  recordResult(interaction, { item: information[0], outcome: 'ok' });
  await interaction.editReply({
    ...allowedMentions(user ? [user.id] : []),
    components: [
      ...(user ? [getMentionComponent(user)] : []),
      getSessionComponent(...information),
    ],
    flags: MessageFlags.IsComponentsV2,
  });
};
