import {
  ApplicationCommandType,
  ContextMenuCommandBuilder,
  type MessageContextMenuCommandInteraction,
} from 'discord.js';

import { safeEphemeralReplyToInteraction } from '@/common/utils/messages.js';
import { DEFAULT_CONFIGURATION } from '@/configuration/bot/defaults.js';
import { getConfigProperty } from '@/configuration/bot/index.js';
import { SendPromptOptionsSchema } from '@/modules/chat/schemas/Chat.js';
import { interactionDiscordContext } from '@/modules/chat/utils/discordContext.js';
import { resolveInteractionChatUser } from '@/modules/chat/utils/interaction.js';
import { getValidatedInferenceModel } from '@/modules/chat/utils/requests.js';
import { handlePromptWithStreaming } from '@/modules/chat/utils/streaming.js';
import { commandErrors, contextCommandNames } from '@/translations/commands.js';
import { localizations } from '@/translations/dictionaries.js';

export const name = contextCommandNames.prompt;

export const data = new ContextMenuCommandBuilder()
  .setName(name)
  .setNameLocalizations(localizations((t) => t.contextCommandNames.prompt))
  .setType(ApplicationCommandType.Message);

export const executePromptContext = async (
  interaction: MessageContextMenuCommandInteraction,
  commandLabel: string,
) => {
  const prompt = interaction.targetMessage.content;

  if (prompt.length === 0) {
    await safeEphemeralReplyToInteraction(
      interaction,
      commandErrors.messageWithoutText,
    );
    return;
  }

  const models =
    interaction.guild === null
      ? DEFAULT_CONFIGURATION.models
      : await getConfigProperty('models', interaction.guild.id);

  const chatUser = await resolveInteractionChatUser(interaction);
  if (chatUser === null) {
    return;
  }

  const inferenceModel = await getValidatedInferenceModel(
    chatUser.id,
    models.inference,
  );

  const options = SendPromptOptionsSchema.parse({
    discordContext: interactionDiscordContext(interaction),
    embeddingsModel: models.embeddings,
    inferenceModel,
    prompt,
    userId: chatUser.id,
  });

  await handlePromptWithStreaming(interaction, options, commandLabel);
};

export const execute = async (
  interaction: MessageContextMenuCommandInteraction,
) => {
  await executePromptContext(interaction, 'Prompt context command');
};
