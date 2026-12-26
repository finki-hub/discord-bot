import { type Message, type User } from 'discord.js';

import type { StreamEvent } from '@/common/types/StreamEvent.js';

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
import { attachFollowUps } from './followUp.js';
import { resolveChatUser } from './identity.js';
import { beginChatOperations, conversationPrivacyKey } from './privacy.js';
import {
  applyStreamEvent,
  getValidatedInferenceModel,
  hasSavableAnswer,
  sendPrompt,
  type StreamAccumulator,
} from './requests.js';
import { appendTimingFootnote } from './timing.js';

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
  {
    authorId,
    heading,
    surface,
  }: { authorId: string; heading: string | undefined; surface: string },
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

    captureException(error, authorId, {
      command: COMMAND_LABEL,
      surface,
    });
  }

  const errorMessage =
    error instanceof ChatApiError
      ? commandErrors.llmUnavailable
      : (LLM_ERRORS[error.message] ?? commandErrors.unknownChatError);

  try {
    await (heading === undefined
      ? message.reply({
          allowedMentions: { repliedUser: false },
          content: errorMessage,
        })
      : message.edit({
          allowedMentions: { parse: [], repliedUser: false },
          content: `${heading}\n${errorMessage}`,
        }));
  } catch {
    // Replying with the error is best-effort; ignore failures.
  }
};

// The conversation a message continues: its chat thread, or the answer it replies to.
export const resolveConversation = (
  { channel, channelId }: Pick<Message, 'channel' | 'channelId'>,
  answerId: string | undefined,
) => {
  const inChatThread =
    channel.isThread() && getConversationHistory(channelId) !== undefined;
  const key = inChatThread ? channelId : answerId;
  if (key === undefined) {
    return null;
  }

  const history = getConversationHistory(key);
  const conversationId = getConversationId(key);
  return history === undefined || conversationId === undefined
    ? null
    : { conversationId, history, inChatThread, key };
};

// Conversations are kept in memory, so a reply to an answer from before a restart
// cannot continue one. Says so instead of ignoring the question.
const explainLostConversation = async (message: Message) => {
  if (
    message.reference === null ||
    message.mentions.repliedUser?.id !== message.client.user.id
  ) {
    return;
  }

  try {
    if (isChatAnswer(await message.fetchReference())) {
      await message.reply({
        allowedMentions: { repliedUser: false },
        content: commandResponses.chatConversationLost,
      });
    }
  } catch {
    // Best-effort: the answer may be deleted or the channel closed to the bot.
  }
};

type Continuation = {
  // Who asks: the bot itself posts the question of a pressed button.
  author: User;
  conversation: NonNullable<ReturnType<typeof resolveConversation>>;
  // Set when the message is the bot's own and shows only this line, the pressed
  // question: the answer is then written in it, under the line.
  heading?: string;
  // The answer replies to this message.
  message: Message;
  prompt: string;
  surface: 'follow_up' | 'reply' | 'thread';
};

// Keeps the conversation from being deleted while it is continued, or null when
// it is being deleted already.
export const holdConversation = (
  { conversationId, key }: Continuation['conversation'],
  userId: string,
) =>
  beginChatOperations([
    ...getConversationUsers(key),
    userId,
    conversationPrivacyKey(conversationId),
  ]);

// The caller holds the conversation until this is done. Whether the question got
// an answer.
export const continueConversation = async ({
  author,
  conversation: { conversationId, history, inChatThread, key },
  heading,
  message,
  prompt,
  surface,
}: Continuation): Promise<boolean> => {
  rememberConversationParticipant(key, author.id);

  trackCommandInvoked(author.id, {
    channel: message.channel,
    command: COMMAND_LABEL,
    guildId: message.guild?.id ?? null,
    surface,
  });

  const state: StreamAccumulator = {
    answer: '',
    errored: false,
  };
  let answered = false;

  try {
    const models =
      message.guild === null
        ? DEFAULT_CONFIGURATION.models
        : await getConfigProperty('models', message.guild.id);
    const chatUser = await resolveChatUser(author);
    const persistence = getPersistenceConversation(key, {
      id: chatUser.id,
      userId: author.id,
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

    const startedAt = Date.now();
    const capture: { responseId: null | string } = { responseId: null };

    const produce = async (emit: (event: StreamEvent) => Promise<void>) => {
      capture.responseId = await sendPrompt(
        options,
        { conversationId: persistence.id, discordUserId: author.id },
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
    };
    const messages = await safeStreamReplyToMessage(message, produce, {
      heading,
    });

    answered = hasSavableAnswer(state);
    if (answered) {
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
        askerId: author.id,
        channel: message.channel,
        conversationId,
        guildId: message.guild?.id ?? null,
        lastMessage: lastAnswer,
        question: prompt,
        responseId: capture.responseId,
        state,
        surface,
        userIds: [...(persistence.session.participants ?? []), author.id],
      });

      void attachFollowUps(lastAnswer, author.id, {
        answer: state.answer,
        conversationId: persistence.id,
        inferenceModel,
        question: prompt,
        userId: chatUser.id,
      });
    }
  } catch (error) {
    await handleConversationError(message, error, {
      authorId: author.id,
      // Text that was already written stays, and the error replies to it.
      heading: state.answer === '' ? heading : undefined,
      surface,
    });
  }

  return answered;
};

export const handleChatMessage = async (message: Message) => {
  if (message.author.bot) {
    return;
  }

  const conversation = resolveConversation(
    message,
    message.reference?.messageId,
  );
  if (conversation === null) {
    await explainLostConversation(message);
    return;
  }

  const prompt = message.content.trim();
  if (prompt.length === 0) {
    return;
  }

  const finish = holdConversation(conversation, message.author.id);
  if (finish === null) return;

  try {
    await continueConversation({
      author: message.author,
      conversation,
      message,
      prompt,
      surface: conversation.inChatThread ? 'thread' : 'reply',
    });
  } finally {
    finish();
  }
};
