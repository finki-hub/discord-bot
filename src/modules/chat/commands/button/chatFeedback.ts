import { type ButtonInteraction, MessageFlags } from 'discord.js';

import { logger } from '@/common/logger/index.js';
import { errorCategory } from '@/common/utils/safeError.js';
import { FeedbackOptionsSchema } from '@/modules/chat/schemas/Chat.js';
import {
  buildFeedbackReasonRow,
  buildFeedbackRow,
  getFeedbackContext,
  isFeedbackEnabled,
} from '@/modules/chat/utils/feedback.js';
import { followUpRows } from '@/modules/chat/utils/followUp.js';
import { resolveChatUser } from '@/modules/chat/utils/identity.js';
import {
  beginChatOperations,
  conversationPrivacyKey,
} from '@/modules/chat/utils/privacy.js';
import { sendFeedback } from '@/modules/chat/utils/requests.js';
import { commandErrors, commandResponses } from '@/translations/commands.js';

export const name = 'chatFeedback';

const recordFeedback = async (
  interaction: ButtonInteraction,
  args: string[],
) => {
  const [action, responseId, askerId] = args;

  if (
    responseId === undefined ||
    askerId === undefined ||
    (action !== 'like' && action !== 'dislike')
  ) {
    await interaction.reply({
      content: commandErrors.commandError,
      flags: MessageFlags.Ephemeral,
    });

    return;
  }

  if (!(await isFeedbackEnabled(interaction.guild?.id ?? null))) {
    await interaction.reply({
      content: commandErrors.feedbackDisabled,
      flags: MessageFlags.Ephemeral,
    });

    return;
  }

  // deferUpdate (not deferReply) so a later editReply edits the source answer
  // message — recolouring its buttons — rather than posting a new ephemeral reply.
  await interaction.deferUpdate();

  try {
    // The API only accepts ratings from registered accounts; this is cached.
    await resolveChatUser(interaction.user, AbortSignal.timeout(3_000));
  } catch (error) {
    logger.warn(`Failed registering feedback rater (${errorCategory(error)})`);
    await interaction.followUp({
      content: commandErrors.feedbackUnavailable,
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  const options = FeedbackOptionsSchema.parse({
    channelId: interaction.channelId,
    client: 'discord',
    clientRef: interaction.message.id,
    feedbackType: action,
    guildId: interaction.guild?.id,
    responseId,
    userId: interaction.user.id,
  });

  const result = await sendFeedback(options);
  if (result !== 'recorded') {
    // Answers from before this process started (or since forgotten) have no
    // context here and will never be stored, so retrying cannot help.
    const unavailableMessage =
      getFeedbackContext(responseId) === undefined
        ? commandErrors.feedbackNotStored
        : commandErrors.feedbackUnavailable;
    await interaction.followUp({
      content:
        result === 'unavailable'
          ? unavailableMessage
          : commandErrors.unknownChatError,
      flags: MessageFlags.Ephemeral,
    });

    return;
  }

  // A dislike also offers a private form for what went wrong.
  await interaction.followUp({
    ...(action === 'dislike'
      ? {
          components: [buildFeedbackReasonRow(responseId, interaction.user.id)],
          content: commandResponses.feedbackRecordedAskReason,
        }
      : { content: commandResponses.feedbackRecorded }),
    flags: MessageFlags.Ephemeral,
  });

  // Everybody can rate an answer, but its buttons show the asker's rating.
  if (interaction.user.id !== askerId) {
    return;
  }

  try {
    // Follow-up questions may have appeared or been used since the press.
    const answer = await interaction.fetchReply();
    await interaction.editReply({
      components: [
        buildFeedbackRow(responseId, askerId, action),
        ...followUpRows(answer),
      ],
    });
  } catch (error) {
    logger.warn(`Failed updating feedback buttons\n${String(error)}`, {
      guildId: interaction.guild?.id,
    });
  }
};

export const execute = async (
  interaction: ButtonInteraction,
  args: string[],
) => {
  const context = getFeedbackContext(args[1] ?? '');
  const finish = beginChatOperations([
    ...(context?.userIds ?? []),
    interaction.user.id,
    ...(context?.conversationId === undefined
      ? []
      : [conversationPrivacyKey(context.conversationId)]),
  ]);
  if (finish === null) {
    await interaction.reply({
      content: commandErrors.llmUnavailable,
      flags: MessageFlags.Ephemeral,
    });
    return;
  }
  try {
    await recordFeedback(interaction, args);
  } finally {
    finish();
  }
};
