import { type Message } from 'discord.js';

import { logger } from '@/common/logger/index.js';
import {
  captureException,
  trackCommandInvoked,
  trackMessageAnswered,
} from '@/common/services/analytics.js';
import { safeStreamReplyToMessage } from '@/common/utils/messages.js';
import { errorCategory } from '@/common/utils/safeError.js';
import { DEFAULT_CONFIGURATION } from '@/configuration/bot/defaults.js';
import { getConfigProperty } from '@/configuration/bot/index.js';
import { commandErrors, commandResponses } from '@/translations/commands.js';

import { MAX_TURN_LENGTH, SendPromptOptionsSchema } from '../schemas/Chat.js';
import { ChatApiError } from '../schemas/Credentials.js';
import { answerCards, showCards, skopjeNow } from './cards.js';
import {
  LLM_ERRORS,
  localizeStreamEvent,
  PRIVATE_STREAM_ERROR_CODES,
  TRANSIENT_LLM_ERRORS,
} from './constants.js';
import {
  getConversationHistory,
  getConversationId,
  getConversationUsers,
  getPersistenceConversation,
  registerConversation,
  rememberConversationParticipant,
} from './conversation.js';
import { messageDiscordContext } from './discordContext.js';
import {
  attachFeedbackButtons,
  isChatAnswer,
  rememberFeedbackContext,
} from './feedback.js';
import { resolveChatUser } from './identity.js';
import { beginChatOperations, conversationPrivacyKey } from './privacy.js';
import {
  applyStreamEvent,
  getValidatedInferenceModel,
  hasSavableAnswer,
  sendPrompt,
  type StreamAccumulator,
} from './requests.js';
import { appendTimingFootnote, withoutFootnote } from './timing.js';

const COMMAND_LABEL = 'chat conversation continuation';

// Someone joining another user's reply chain gets their own stored conversation
// but never saw the notice under the original answer.
const appendAnswerFootnote = async ({
  lastMessage,
  message,
  persistence,
  timing,
}: {
  lastMessage: Message | undefined;
  message: Message;
  persistence: { markNoticeShown: () => void; noticePending: boolean };
  timing: { startedAt: number };
}) => {
  if (!persistence.noticePending) {
    await appendTimingFootnote(lastMessage, timing);
    return;
  }

  const notice = commandResponses.chatStorageNotice;
  if (!(await appendTimingFootnote(lastMessage, { ...timing, notice }))) {
    try {
      await message.reply({
        allowedMentions: { repliedUser: false },
        content: `-# ${notice}`,
      });
    } catch {
      // The notice is best-effort; the answer itself was already delivered.
    }
  }
  persistence.markNoticeShown();
};

const finalizeChatAnswer = async (params: {
  askerId: string;
  channel: Message['channel'];
  conversationId: string;
  guildId: null | string;
  lastMessage: Message | undefined;
  question: string;
  responseId: null | string;
  state: StreamAccumulator;
  surface: string;
  userIds: string[];
}) => {
  const { responseId } = params;

  if (responseId !== null) {
    trackMessageAnswered(params.askerId, {
      channel: params.channel,
      command: COMMAND_LABEL,
      guildId: params.guildId,
      responseId,
      surface: params.surface,
    });
    rememberFeedbackContext(responseId, {
      answer: params.state.answer,
      conversationId: params.conversationId,
      question: params.question,
      userId: params.askerId,
      userIds: params.userIds,
    });
  }

  await attachFeedbackButtons({
    askerId: params.askerId,
    guildId: params.guildId,
    message: params.lastMessage,
    responseId,
  });
};

const showReplyCards = async (
  answer: Message | undefined,
  state: StreamAccumulator,
  question: string,
) =>
  answer === undefined
    ? { answer, cards: [] }
    : showCards({
        embeds: answerCards(state.widgets ?? [], {
          answer: state.answer,
          now: skopjeNow(),
          question,
        }),
        message: answer,
        send: (embeds) =>
          answer.reply({
            allowedMentions: { parse: [], repliedUser: false },
            embeds,
          }),
      });

const handleConversationError = async (
  message: Message,
  error: unknown,
  surface: string,
) => {
  if (!Error.isError(error)) {
    throw error;
  }

  if (TRANSIENT_LLM_ERRORS.has(error.message)) {
    logger.warn(`Transient LLM failure when executing ${COMMAND_LABEL}`, {
      guildId: message.guild?.id,
    });
  } else {
    logger.error(
      `Failed continuing chat conversation (${errorCategory(error)})`,
      {
        guildId: message.guild?.id,
      },
    );

    captureException(error, message.author.id, {
      command: COMMAND_LABEL,
      surface,
    });
  }

  const errorMessage =
    error instanceof ChatApiError
      ? commandErrors.llmUnavailable
      : (LLM_ERRORS[error.message] ?? commandErrors.unknownChatError);

  try {
    await message.reply({
      allowedMentions: { repliedUser: false },
      content: errorMessage,
    });
  } catch {
    // Replying with the error is best-effort; ignore failures.
  }
};

// The conversation a message continues: its chat thread, or the answer it replies to.
const resolveConversation = (message: Message) => {
  const inChatThread =
    message.channel.isThread() &&
    getConversationHistory(message.channelId) !== undefined;
  const key = inChatThread ? message.channelId : message.reference?.messageId;
  if (key === undefined) {
    return null;
  }

  const history = getConversationHistory(key);
  const conversationId = getConversationId(key);
  return history === undefined || conversationId === undefined
    ? null
    : { conversationId, history, inChatThread, key };
};

const STARTED_AT = Date.now() - process.uptime() * 1_000;

// Conversations are kept in memory, so after a restart one is started again from
// the answer the message replies to. A later answer is missing only because its
// conversation was forgotten, so it stays that way.
const restoreConversation = async (message: Message) => {
  const messageId = message.reference?.messageId;
  if (
    messageId === undefined ||
    message.mentions.repliedUser?.id !== message.client.user.id
  ) {
    return null;
  }

  try {
    const answer = await message.fetchReference();
    const content = withoutFootnote(answer.content).trim();
    if (
      content === '' ||
      answer.createdTimestamp >= STARTED_AT ||
      !isChatAnswer(answer)
    ) {
      return null;
    }
    registerConversation([messageId], [{ content, role: 'assistant' }]);
  } catch {
    // The answer was deleted, or the bot can no longer read the channel.
    return null;
  }

  return resolveConversation(message);
};

export const handleChatMessage = async (message: Message) => {
  if (message.author.bot) {
    return;
  }

  const conversation =
    resolveConversation(message) ?? (await restoreConversation(message));
  if (conversation === null) {
    return;
  }

  const { conversationId, history, inChatThread, key } = conversation;

  const prompt = message.content.trim();
  if (prompt.length === 0) {
    return;
  }

  const surface = inChatThread ? 'thread' : 'reply';
  const finish = beginChatOperations([
    ...getConversationUsers(key),
    message.author.id,
    conversationPrivacyKey(conversationId),
  ]);
  if (finish === null) return;
  rememberConversationParticipant(key, message.author.id);

  trackCommandInvoked(message.author.id, {
    channel: message.channel,
    command: COMMAND_LABEL,
    guildId: message.guild?.id ?? null,
    surface,
  });

  try {
    const models =
      message.guild === null
        ? DEFAULT_CONFIGURATION.models
        : await getConfigProperty('models', message.guild.id);
    const chatUser = await resolveChatUser(message.author);
    const persistence = getPersistenceConversation(key, {
      id: chatUser.id,
      userId: message.author.id,
    });
    const inferenceModel = await getValidatedInferenceModel(
      chatUser.id,
      models.inference,
    );
    const options = SendPromptOptionsSchema.parse({
      discordContext: messageDiscordContext(message),
      embeddingsModel: models.embeddings,
      history,
      inferenceModel,
      prompt,
      userId: chatUser.id,
    });

    try {
      if (message.channel.isSendable()) {
        await message.channel.sendTyping();
      }
    } catch {
      // The typing indicator is best-effort and must never break the reply.
    }

    const state: StreamAccumulator = {
      answer: '',
      errored: false,
    };
    const startedAt = Date.now();
    const capture: { responseId: null | string } = { responseId: null };

    const messages = await safeStreamReplyToMessage(message, async (emit) => {
      capture.responseId = await sendPrompt(
        options,
        { conversationId: persistence.id, discordUserId: message.author.id },
        async (event) => {
          const localizedEvent = localizeStreamEvent(event);
          const publicEvent =
            localizedEvent.type === 'error' &&
            PRIVATE_STREAM_ERROR_CODES.has(localizedEvent.code)
              ? { ...localizedEvent, message: commandErrors.unknownChatError }
              : localizedEvent;
          applyStreamEvent(state, publicEvent);
          await emit(publicEvent);
        },
      );
    });

    if (hasSavableAnswer(state)) {
      // Later edits start from the message the cards went on.
      const { answer: lastAnswer, cards } = await showReplyCards(
        messages.at(-1),
        state,
        prompt,
      );
      // Replying to the cards continues the conversation too.
      const messageIds = [...messages, ...cards].map((sent) => sent.id);
      registerConversation(
        inChatThread ? [message.channelId] : messageIds,
        [
          ...history,
          { content: prompt, role: 'user' },
          {
            content: state.answer.slice(0, MAX_TURN_LENGTH),
            role: 'assistant',
          },
        ],
        persistence.session,
      );

      await appendAnswerFootnote({
        lastMessage: lastAnswer,
        message,
        persistence,
        timing: { startedAt },
      });

      await finalizeChatAnswer({
        askerId: message.author.id,
        channel: message.channel,
        conversationId,
        guildId: message.guild?.id ?? null,
        lastMessage: lastAnswer,
        question: prompt,
        responseId: capture.responseId,
        state,
        surface,
        userIds: [
          ...(persistence.session.participants ?? []),
          message.author.id,
        ],
      });
    }
  } catch (error) {
    await handleConversationError(message, error, surface);
  } finally {
    finish();
  }
};
