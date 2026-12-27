import {
  type ChatInputCommandInteraction,
  MessageFlags,
  SlashCommandBuilder,
} from 'discord.js';

import { recordResult } from '@/common/services/interactionResult.js';
import { safeEphemeralReplyToInteraction } from '@/common/utils/messages.js';
import { getQuestions } from '@/modules/faq/utils/api.js';
import { getListQuestionsComponent } from '@/modules/list/components/components.js';
import { commandDescriptions, commandErrors } from '@/translations/commands.js';
import { localizations } from '@/translations/dictionaries.js';

export const name = 'questions';

export const data = new SlashCommandBuilder()
  .setName(name)
  .setDescription(commandDescriptions[name])
  .setDescriptionLocalizations(
    localizations((t) => t.commandDescriptions[name]),
  );

export const execute = async (interaction: ChatInputCommandInteraction) => {
  const questions = await getQuestions();

  if (questions === null) {
    recordResult(interaction, { outcome: 'unavailable' });
    await safeEphemeralReplyToInteraction(
      interaction,
      commandErrors.questionsFetchFailed,
    );

    return;
  }

  await interaction.editReply({
    components: [getListQuestionsComponent(questions, 0)],
    flags: MessageFlags.IsComponentsV2,
  });
};
