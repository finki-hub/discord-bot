import {
  type ChatInputCommandInteraction,
  MessageFlags,
  SlashCommandBuilder,
} from 'discord.js';

import { DEFAULT_CONFIGURATION } from '@/configuration/bot/defaults.js';
import { getConfigProperty } from '@/configuration/bot/index.js';
import {
  commandDescriptions,
  commandResponses,
  optionDescriptions,
} from '@/translations/commands.js';
import { localizations } from '@/translations/dictionaries.js';

import { MAX_TURN_LENGTH, SendPromptOptionsSchema } from '../schemas/Chat.js';
import { interactionDiscordContext } from './discordContext.js';
import { resolveInteractionChatUser } from './interaction.js';
import { getValidatedInferenceModel } from './requests.js';
import { handlePromptWithStreaming } from './streaming.js';

type CommonCommandOptions = {
  readonly allowPrivate?: boolean;
  readonly allowReasoning?: boolean;
};

export const getCommonCommand = (
  name: keyof typeof commandDescriptions,
  { allowPrivate = false, allowReasoning = true }: CommonCommandOptions = {},
) => {
  const data = new SlashCommandBuilder()
    .setName(name)
    .setDescription(commandDescriptions[name])
    .setDescriptionLocalizations(
      localizations((t) => t.commandDescriptions[name]),
    )
    .addStringOption((option) =>
      option
        .setName('prompt')
        .setDescription(optionDescriptions.question)
        .setDescriptionLocalizations(
          localizations((t) => t.optionDescriptions.question),
        )
        .setRequired(true)
        .setMaxLength(MAX_TURN_LENGTH),
    );

  if (allowPrivate) {
    data.addBooleanOption((option) =>
      option
        .setName('private')
        .setDescription(optionDescriptions.private)
        .setDescriptionLocalizations(
          localizations((t) => t.optionDescriptions.private),
        )
        .setRequired(false),
    );
  }

  if (allowReasoning) {
    data.addBooleanOption((option) =>
      option
        .setName('reasoning')
        .setDescription(optionDescriptions.reasoning)
        .setDescriptionLocalizations(
          localizations((t) => t.optionDescriptions.reasoning),
        )
        .setRequired(false),
    );
  }

  const execute = async (interaction: ChatInputCommandInteraction) => {
    let streamingStarted = false;
    try {
      const prompt = interaction.options.getString('prompt', true);
      const reasoning = allowReasoning
        ? (interaction.options.getBoolean('reasoning') ?? undefined)
        : false;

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
        reasoning,
        userId: chatUser.id,
      });

      streamingStarted = true;
      await handlePromptWithStreaming(
        interaction,
        options,
        'chat query command',
      );
    } finally {
      if (!streamingStarted) {
        await interaction.followUp({
          content: commandResponses.chatStorageNotice,
          flags: MessageFlags.Ephemeral,
        });
      }
    }
  };

  return { data, execute };
};
