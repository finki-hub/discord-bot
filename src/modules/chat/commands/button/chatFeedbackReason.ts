import { type ButtonInteraction, MessageFlags } from 'discord.js';

import { buildFeedbackReasonModal } from '@/modules/chat/utils/feedback.js';
import { commandErrors } from '@/translations/commands.js';

export const name = 'chatFeedbackReason';

// Opens the reason form for an answer somebody just disliked.
export const execute = async (
  interaction: ButtonInteraction,
  args: string[],
) => {
  const [responseId, raterId] = args;

  if (responseId === undefined || raterId === undefined) {
    await interaction.reply({
      content: commandErrors.commandError,
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  if (interaction.user.id !== raterId) {
    await interaction.reply({
      content: commandErrors.buttonNoPermission,
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  await interaction.showModal(buildFeedbackReasonModal(responseId));
};
