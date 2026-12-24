import {
  ApplicationCommandOptionType,
  type ChatInputCommandInteraction,
  DiscordAPIError,
  type InteractionDeferReplyOptions,
  MessageFlags,
  type RepliableInteraction,
} from 'discord.js';

import { logger } from '@/common/logger/index.js';
import { getMemberFromGuild } from '@/common/utils/guild.js';
import { name as chatFeedbackButtonId } from '@/modules/chat/commands/button/chatFeedback.js';
import { name as chatFollowUpButtonId } from '@/modules/chat/commands/button/chatFollowUp.js';
import { name as chatForgetButtonId } from '@/modules/chat/commands/button/chatForget.js';
import { name as forgetCommandId } from '@/modules/chat/commands/chat/forget.js';
import { FEEDBACK_REASON_ID as chatFeedbackReasonButtonId } from '@/modules/chat/utils/feedback.js';
import { name as listCommandsButtonId } from '@/modules/list/commands/button/listCommands.js';
import { name as listLinksButtonId } from '@/modules/list/commands/button/listLinks.js';
import { name as listQuestionsButtonId } from '@/modules/list/commands/button/listQuestions.js';
import { name as ticketCloseButtonId } from '@/modules/ticket/commands/button/ticketClose.js';
import { name as ticketCreateButtonId } from '@/modules/ticket/commands/button/ticketCreate.js';
import { commandErrors } from '@/translations/commands.js';

import {
  commandRequiresPermissions,
  hasCommandPermission,
} from '../utils/permissions.js';

const nonDeferredCommands = new Set<string>([
  chatFeedbackButtonId,
  // Opens a modal, which cannot follow a deferred reply.
  chatFeedbackReasonButtonId,
  // Removes the pressed buttons, then answers in a new message.
  chatFollowUpButtonId,
  // Updates the prompt that `/forget` replies with.
  chatForgetButtonId,
  forgetCommandId,
  listCommandsButtonId,
  listLinksButtonId,
  listQuestionsButtonId,
  // Replies with a prompt, then updates that prompt when confirmed.
  ticketCloseButtonId,
  ticketCreateButtonId,
]);

export const shouldDeferCommand = (...commandNames: string[]): boolean =>
  commandNames.every((commandName) => !nonDeferredCommands.has(commandName));

// A boolean `private` option is the chat-command opt-in for an ephemeral
// response. The handler must decide this before deferring, because a public
// deferral cannot be turned private later.
export const getDeferReplyOptions = (
  interaction: ChatInputCommandInteraction,
): InteractionDeferReplyOptions | undefined => {
  const option = interaction.options.get('private');
  return option?.type === ApplicationCommandOptionType.Boolean &&
    option.value === true
    ? { flags: MessageFlags.Ephemeral }
    : undefined;
};

export const isMissingPermissionsError = (error: unknown): boolean =>
  error instanceof DiscordAPIError &&
  (error.code === 50_001 ||
    error.code === 50_013 ||
    error.message.includes('Missing Permissions') ||
    error.message.includes('Missing Access'));

export const notifyInteractionError = async (
  interaction: RepliableInteraction,
  errorMessage: string,
) => {
  try {
    // A deferUpdate keeps the original component message. Editing it would
    // replace the list card with the error, so notify through a follow-up.
    if (
      interaction.isButton() &&
      interaction.deferred &&
      interaction.ephemeral !== true
    ) {
      await interaction.followUp({
        content: errorMessage,
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    await (interaction.deferred || interaction.replied
      ? interaction.editReply({ content: errorMessage })
      : interaction.reply({
          content: errorMessage,
          flags: MessageFlags.Ephemeral,
        }));
  } catch (error) {
    if (!(error instanceof Error)) {
      throw error;
    }
    // Notifying the user can fail if the interaction expired; ignore it.
  }
};

export const notifyMissingApplicationCommand = async (
  interaction: RepliableInteraction,
  commandName: string,
) => {
  logger.warn(`Command for interaction ${commandName} not found`, {
    guildId: interaction.guild?.id,
  });
  await interaction.reply({
    content: commandErrors.commandError,
    flags: MessageFlags.Ephemeral,
  });
};

export const hasInteractionCommandPermission = async (
  interaction: RepliableInteraction,
  commandName: string,
): Promise<boolean> => {
  const member =
    interaction.guild === null
      ? null
      : await getMemberFromGuild(interaction.user.id, interaction.guild);

  if (member === null) {
    if (!commandRequiresPermissions(commandName)) {
      return true;
    }
    logger.warn('Guild-only command used in DMs', {
      guildId: interaction.guild?.id,
    });
    await interaction.reply({
      content: commandErrors.commandGuildOnly,
      flags: MessageFlags.Ephemeral,
    });
    return false;
  }

  if (await hasCommandPermission(member, commandName)) {
    return true;
  }
  await interaction.reply({
    content: commandErrors.commandNoPermission,
    flags: MessageFlags.Ephemeral,
  });
  return false;
};

export const getSurface = (guildId: null | string) =>
  guildId === null ? ('dm' as const) : ('guild' as const);

export const errorName = (error: unknown) =>
  Error.isError(error) ? error.name : 'Error';
