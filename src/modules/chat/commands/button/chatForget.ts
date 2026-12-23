import {
  ActionRowBuilder,
  ButtonBuilder,
  type ButtonInteraction,
  ButtonStyle,
} from 'discord.js';

import { logger } from '@/common/logger/index.js';
import { recordResult } from '@/common/services/interactionResult.js';
import { ChatApiError } from '@/modules/chat/schemas/Credentials.js';
import {
  forgetConversations,
  getUserConversationIds,
} from '@/modules/chat/utils/conversation.js';
import { forgetFeedbackContexts } from '@/modules/chat/utils/feedback.js';
import { resolveChatUser } from '@/modules/chat/utils/identity.js';
import {
  conversationPrivacyKey,
  forgetChatUser,
} from '@/modules/chat/utils/privacy.js';
import { deleteChatHistory } from '@/modules/chat/utils/requests.js';
import {
  commandErrors,
  commandResponseFunctions,
  commandResponses,
} from '@/translations/commands.js';
import { labels } from '@/translations/labels.js';

export const name = 'chatForget';

export const forgetComponents = () => [
  new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder()
      .setCustomId(name)
      .setLabel(labels.deleteChats)
      .setStyle(ButtonStyle.Danger),
  ),
];

// The button under the private `/forget` prompt, so only its owner can press it.
export const execute = async (interaction: ButtonInteraction) => {
  // Without the button, a second press cannot start another deletion.
  await interaction.update({
    components: [],
    content: commandResponses.chatHistoryDeleting,
  });

  try {
    const chatUser = await resolveChatUser(interaction.user);
    const deleted = await forgetChatUser(
      [
        interaction.user.id,
        ...[...getUserConversationIds(interaction.user.id)].map(
          conversationPrivacyKey,
        ),
      ],
      () => {
        forgetFeedbackContexts(
          interaction.user.id,
          forgetConversations(interaction.user.id),
        );
      },
      () => deleteChatHistory(chatUser.id),
    );
    await interaction.editReply(
      commandResponseFunctions.chatHistoryDeleted(
        deleted.deleted_conversations,
        deleted.deleted_feedback,
      ),
    );
  } catch (error) {
    if (!(error instanceof ChatApiError)) {
      throw error;
    }

    logger.error(`Failed deleting chat history (HTTP ${error.status})`, {
      guildId: interaction.guild?.id,
    });
    recordResult(interaction, { outcome: 'error' });
    await interaction.editReply({
      components: forgetComponents(),
      content: commandErrors.chatHistoryDeleteFailed,
    });
  }
};
