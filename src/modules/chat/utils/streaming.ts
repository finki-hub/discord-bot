import {
  type ChatInputCommandInteraction,
  type Message,
  type MessageContextMenuCommandInteraction,
  type MessageEditOptions,
  MessageFlags,
  type UserContextMenuCommandInteraction,
} from 'discord.js';
import { randomUUID } from 'node:crypto';

import type { StreamEvent } from '@/common/types/StreamEvent.js';

import { logger } from '@/common/logger/index.js';
import {
  captureException,
  trackMessageAnswered,
} from '@/common/services/analytics.js';
import {
  safeEphemeralReplyToInteraction,
  safeStreamReplyToInteraction,
} from '@/common/utils/messages.js';
import { errorCategory } from '@/common/utils/safeError.js';
import { commandErrors, commandResponses } from '@/translations/commands.js';

import { MAX_TURN_LENGTH, type SendPromptOptions } from '../schemas/Chat.js';
import { answerCards, showCards, skopjeNow } from './cards.js';
import {
  LLM_ERRORS,
  localizeStreamEvent,
  PRIVATE_STREAM_ERROR_CODES,
  TRANSIENT_LLM_ERRORS,
} from './constants.js';
import { registerConversation } from './conversation.js';
import { attachFeedbackButtons, rememberFeedbackContext } from './feedback.js';
import { attachFollowUps } from './followUp.js';
import { recordChatFailure } from './outcome.js';
import { beginChatOperations, conversationPrivacyKey } from './privacy.js';
import {
  applyStreamEvent,
  hasSavableAnswer,
  sendPrompt,
  type StreamAccumulator,
} from './requests.js';
import { appendTimingFootnote } from './timing.js';

const EPHEMERAL_ERROR_CODES = new Set([
  ...PRIVATE_STREAM_ERROR_CODES,
  'free_tier_unavailable',
  'LLM_DISABLED',
  'LLM_NOT_READY',
  'LLM_TIMEOUT',
  'LLM_UNAVAILABLE',
]);

type StreamableInteraction =
  | ChatInputCommandInteraction
  | MessageContextMenuCommandInteraction
  | UserContextMenuCommandInteraction;

type StreamEventContext = {
  readonly emit: (event: StreamEvent) => Promise<void>;
  readonly ephemeralError: { message: null | string };
  readonly event: StreamEvent;
  readonly state: StreamAccumulator;
};

const forwardStreamEvent = async ({
  emit,
  ephemeralError,
  event,
  state,
}: StreamEventContext): Promise<void> => {
  const localizedEvent = localizeStreamEvent(event);

  if (
    localizedEvent.type === 'error' &&
    EPHEMERAL_ERROR_CODES.has(localizedEvent.code)
  ) {
    applyStreamEvent(state, localizedEvent);
    ephemeralError.message = localizedEvent.message;
    await emit({ type: 'reset' });
    return;
  }

  applyStreamEvent(state, localizedEvent);
  await emit(localizedEvent);
};

const replyStreamError = async (
  interaction: StreamableInteraction,
  errorMessage: string,
  ephemeral: boolean,
): Promise<void> => {
  if (ephemeral) {
    await safeEphemeralReplyToInteraction(interaction, errorMessage);
    return;
  }

  await (interaction.deferred || interaction.replied
    ? interaction.editReply(errorMessage)
    : interaction.reply({
        content: errorMessage,
        flags: MessageFlags.Ephemeral,
      }));
};

type FinalizeAnswerOptions = {
  readonly capture: { responseId: null | string };
  readonly commandLabel: string;
  readonly conversationId: string;
  readonly interaction: StreamableInteraction;
  readonly messages: Message[];
  readonly options: SendPromptOptions;
  readonly startedAt: number;
  readonly state: StreamAccumulator;
};

const finalizeAnswer = async ({
  capture,
  commandLabel,
  conversationId,
  interaction,
  messages,
  options,
  startedAt,
  state,
}: FinalizeAnswerOptions): Promise<boolean> => {
  const originalMessageId = messages[0]?.id;
  const ephemeral = interaction.ephemeral === true;
  const editEphemeralMessage = ephemeral
    ? (message: Message, content: string) =>
        message.id === originalMessageId
          ? interaction.editReply({ content })
          : interaction.webhook.editMessage(message, { content })
    : undefined;
  const editEphemeralComponents = ephemeral
    ? (message: Message, editOptions: MessageEditOptions) =>
        message.id === originalMessageId
          ? interaction.editReply(editOptions)
          : interaction.webhook.editMessage(message, editOptions)
    : undefined;

  // Later edits start from the message the cards went on.
  const { answer: lastMessage, cards } = await showCards({
    ...(editEphemeralComponents !== undefined && {
      edit: editEphemeralComponents,
    }),
    embeds: answerCards(state.widgets ?? [], {
      answer: state.answer,
      now: skopjeNow(),
      question: options.messages.at(-1)?.content ?? '',
    }),
    message: messages.at(-1),
    send: (embeds) =>
      interaction.followUp({
        allowedMentions: { parse: [] },
        embeds,
        ...(ephemeral && { flags: MessageFlags.Ephemeral }),
      }),
  });

  // Replying to the cards continues the conversation too.
  const messageIds = [...messages, ...cards].map((message) => message.id);
  registerConversation(
    messageIds,
    [
      ...options.messages,
      { content: state.answer.slice(0, MAX_TURN_LENGTH), role: 'assistant' },
    ],
    {
      accountId: options.user_id,
      conversationId,
      userId: interaction.user.id,
    },
  );

  const noticePending = !(await appendTimingFootnote(lastMessage, {
    // A private answer cannot be replied to.
    ...(editEphemeralMessage === undefined
      ? { hint: commandResponses.chatReplyHint }
      : { edit: editEphemeralMessage }),
    notice: commandResponses.chatStorageNotice,
    startedAt,
  }));

  const { responseId } = capture;
  if (responseId !== null) {
    trackMessageAnswered(interaction.user.id, {
      channel: interaction.channel,
      command: commandLabel,
      guildId: interaction.guild?.id ?? null,
      responseId,
      surface: 'interaction',
    });
    rememberFeedbackContext(responseId, {
      answer: state.answer,
      conversationId,
      question: options.messages.at(-1)?.content,
      userId: interaction.user.id,
      userIds: [interaction.user.id],
    });
    await attachFeedbackButtons({
      askerId: interaction.user.id,
      ...(editEphemeralComponents !== undefined && {
        edit: editEphemeralComponents,
      }),
      guildId: interaction.guild?.id ?? null,
      message: lastMessage,
      responseId,
    });
  }

  // A private answer cannot be continued.
  if (!ephemeral) {
    void attachFollowUps(lastMessage, interaction.user.id, {
      answer: state.answer,
      conversationId,
      inferenceModel: options.inference_model,
      question: options.messages.at(-1)?.content ?? '',
      userId: options.user_id,
    });
  }

  return noticePending;
};

export const handlePromptWithStreaming = async (
  interaction:
    | ChatInputCommandInteraction
    | MessageContextMenuCommandInteraction
    | UserContextMenuCommandInteraction,
  options: SendPromptOptions,
  commandLabel: string,
) => {
  const conversationId = randomUUID();
  const finish = beginChatOperations([
    interaction.user.id,
    conversationPrivacyKey(conversationId),
  ]);
  if (finish === null) {
    recordChatFailure(interaction, 'LLM_UNAVAILABLE');
    await safeEphemeralReplyToInteraction(
      interaction,
      commandErrors.llmUnavailable,
    );
    return;
  }
  // Requests rejected before admission (credentials, quota) are never stored.
  let noticePending = false;
  try {
    const state: StreamAccumulator = {
      answer: '',
      errored: false,
    };
    const startedAt = Date.now();
    const capture: { responseId: null | string } = { responseId: null };
    const ephemeralError: { message: null | string } = { message: null };

    const messages = await safeStreamReplyToInteraction(
      interaction,
      async (emit) => {
        capture.responseId = await sendPrompt(
          options,
          { conversationId, discordUserId: interaction.user.id },
          async (event) => {
            if (event.type === 'error') {
              recordChatFailure(interaction, event.code);
            }

            await forwardStreamEvent({
              emit,
              ephemeralError,
              event,
              state,
            });
          },
        );
      },
    );

    if (ephemeralError.message !== null) {
      await safeEphemeralReplyToInteraction(
        interaction,
        ephemeralError.message,
      );
      return;
    }

    noticePending = true;
    if (hasSavableAnswer(state)) {
      noticePending = await finalizeAnswer({
        capture,
        commandLabel,
        conversationId,
        interaction,
        messages,
        options,
        startedAt,
        state,
      });
    }
  } catch (error) {
    if (!Error.isError(error)) {
      throw error;
    }

    recordChatFailure(interaction, error.message);

    if (TRANSIENT_LLM_ERRORS.has(error.message)) {
      logger.warn('Transient LLM failure when streaming chat response', {
        guildId: interaction.guild?.id,
      });
    } else {
      logger.error(`Failed streaming chat response (${errorCategory(error)})`, {
        guildId: interaction.guild?.id,
      });

      captureException(error, interaction.user.id, {
        command: commandLabel,
        surface: 'interaction',
      });
    }

    const errorMessage =
      LLM_ERRORS[error.message] ?? commandErrors.unknownChatError;
    // A failure after admission can still be stored; credential and quota denials cannot.
    noticePending = !EPHEMERAL_ERROR_CODES.has(error.message);

    await replyStreamError(
      interaction,
      errorMessage,
      EPHEMERAL_ERROR_CODES.has(error.message),
    );
  } finally {
    try {
      if (noticePending) {
        // Also covers empty/error responses and full-length answers. Keep error
        // notices private rather than changing the visibility of the response.
        await interaction.followUp({
          content: commandResponses.chatStorageNotice,
          flags: MessageFlags.Ephemeral,
        });
      }
    } catch (error) {
      logger.warn(`Failed sending storage notice (${errorCategory(error)})`, {
        guildId: interaction.guild?.id,
      });
    } finally {
      finish();
    }
  }
};
