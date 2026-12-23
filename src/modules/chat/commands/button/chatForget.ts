import { type ButtonInteraction } from 'discord.js';

import { logger } from '@/common/logger/index.js';
import { recordResult } from '@/common/services/interactionResult.js';
import { ChatApiError } from '@/modules/chat/schemas/Credentials.js';
import {
  forgetConversations,
  getUserConversationIds,
} from '@/modules/chat/utils/conversation.js';
import { forgetFeedbackContexts } from '@/modules/chat/utils/feedback.js';
import { resolveInteractionChatUser } from '@/modules/chat/utils/interaction.js';
import {
  conversationPrivacyKey,
  forgetChatUser,
} from '@/modules/chat/utils/privacy.js';
import { deleteChatHistory } from '@/modules/chat/utils/requests.js';
import {
  commandErrors,
  commandResponseFunctions,
} from '@/translations/commands.js';

export const name = 'chatForget';

// The button under the private `/forget` prompt, so only its owner can press it.
export const execute = async (interaction: ButtonInteraction) => {
  await interaction.deferUpdate();
  const chatUser = await resolveInteractionChatUser(interaction);
  if (chatUser === null) {
    return;
  }

  try {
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
    await interaction.editReply({
      components: [],
      content: commandResponseFunctions.chatHistoryDeleted(
        deleted.deleted_conversations,
        deleted.deleted_feedback,
      ),
    });
  } catch (error) {
    if (!(error instanceof ChatApiError)) {
      throw error;
    }

    logger.error(`Failed deleting chat history (HTTP ${error.status})`, {
      guildId: interaction.guild?.id,
    });
    recordResult(interaction, { outcome: 'error' });
    // The button stays, so the user can try again.
    await interaction.editReply(commandErrors.chatHistoryDeleteFailed);
  }
};
