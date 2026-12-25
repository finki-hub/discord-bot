import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ComponentType,
  LabelBuilder,
  type Message,
  type MessageEditOptions,
  ModalBuilder,
  StringSelectMenuBuilder,
  TextInputBuilder,
  TextInputStyle,
} from 'discord.js';

import { logger } from '@/common/logger/index.js';
import { getFeedbackProperty } from '@/configuration/bot/index.js';
import { FEEDBACK_REASONS } from '@/modules/chat/schemas/Chat.js';
import { feedbackReasonComponents } from '@/translations/components.js';

const FEEDBACK_BUTTON_ID = 'chatFeedback';
export const FEEDBACK_REASON_ID = 'chatFeedbackReason';
export const FEEDBACK_REASON_FIELD = 'reason';
export const FEEDBACK_COMMENT_FIELD = 'comment';
const MAX_TRACKED_RESPONSES = 1_000;

// Best-effort enrichment cache: a miss never blocks recording feedback, because
// acceptance and ownership ride the customId, not this map.
type FeedbackContext = {
  answer: string;
  conversationId?: string | undefined;
  question?: string | undefined;
  updatedAt: number;
  userId?: string | undefined;
  userIds?: string[] | undefined;
};

const contexts = new Map<string, FeedbackContext>();

const evictOldest = () => {
  while (contexts.size > MAX_TRACKED_RESPONSES) {
    let oldestKey: string | undefined;
    let oldestAt = Infinity;

    for (const [key, value] of contexts) {
      if (value.updatedAt >= oldestAt) {
        continue;
      }

      oldestAt = value.updatedAt;
      oldestKey = key;
    }

    if (oldestKey === undefined) {
      break;
    }

    contexts.delete(oldestKey);
  }
};

export const rememberFeedbackContext = (
  responseId: string,
  context: Omit<FeedbackContext, 'updatedAt'>,
) => {
  contexts.set(responseId, { ...context, updatedAt: Date.now() });
  evictOldest();
};

export const getFeedbackContext = (responseId: string) =>
  contexts.get(responseId);

export const forgetFeedbackContexts = (
  userId: string,
  conversationIds: ReadonlySet<string> = new Set(),
) => {
  for (const [key, context] of contexts) {
    if (
      context.userId === userId ||
      context.userIds?.includes(userId) === true ||
      (context.conversationId !== undefined &&
        conversationIds.has(context.conversationId))
    )
      contexts.delete(key);
  }
};

export const isFeedbackEnabled = async (
  guildId: null | string,
): Promise<boolean> =>
  guildId === null ? true : getFeedbackProperty('enabled', guildId);

type FeedbackType = 'dislike' | 'like';

export const buildFeedbackRow = (
  responseId: string,
  askerId: string,
  selected?: FeedbackType,
) => {
  const likeStyle =
    selected === 'like' ? ButtonStyle.Success : ButtonStyle.Secondary;
  const dislikeStyle =
    selected === 'dislike' ? ButtonStyle.Danger : ButtonStyle.Secondary;

  return new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder()
      .setCustomId(`${FEEDBACK_BUTTON_ID}:like:${responseId}:${askerId}`)
      .setEmoji('👍')
      .setStyle(likeStyle),
    new ButtonBuilder()
      .setCustomId(`${FEEDBACK_BUTTON_ID}:dislike:${responseId}:${askerId}`)
      .setEmoji('👎')
      .setStyle(dislikeStyle),
  );
};

// Only chat answers carry the feedback buttons.
export const isChatAnswer = ({ components }: Message): boolean =>
  components.some(
    (row) =>
      row.type === ComponentType.ActionRow &&
      row.components.some(
        (component) =>
          'customId' in component &&
          component.customId?.startsWith(`${FEEDBACK_BUTTON_ID}:`) === true,
      ),
  );

// Offered with the private thanks for a dislike; only its rater can open it.
export const buildFeedbackReasonRow = (responseId: string, raterId: string) =>
  new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder()
      .setCustomId(`${FEEDBACK_REASON_ID}:${responseId}:${raterId}`)
      .setLabel(feedbackReasonComponents.button)
      .setStyle(ButtonStyle.Secondary),
  );

export const buildFeedbackReasonModal = (responseId: string) =>
  new ModalBuilder()
    .setCustomId(`${FEEDBACK_REASON_ID}:${responseId}`)
    .setTitle(feedbackReasonComponents.title)
    .addLabelComponents(
      new LabelBuilder()
        .setLabel(feedbackReasonComponents.reasonLabel)
        .setStringSelectMenuComponent(
          new StringSelectMenuBuilder()
            .setCustomId(FEEDBACK_REASON_FIELD)
            .setMinValues(1)
            .setMaxValues(1)
            .addOptions(
              FEEDBACK_REASONS.map((reason) => ({
                label: feedbackReasonComponents.reasons[reason],
                value: reason,
              })),
            ),
        ),
      new LabelBuilder()
        .setLabel(feedbackReasonComponents.commentLabel)
        .setTextInputComponent(
          new TextInputBuilder()
            .setCustomId(FEEDBACK_COMMENT_FIELD)
            .setStyle(TextInputStyle.Paragraph)
            .setRequired(false)
            .setMaxLength(1_000),
        ),
    );

// The customId carries the response id and asker id, so the click handler is
// restart-safe and works on both surfaces (interactionMetadata is null on
// thread/message-sourced buttons).
export const attachFeedbackButtons = async ({
  askerId,
  edit,
  guildId,
  message,
  responseId,
}: {
  askerId: string;
  edit?: (message: Message, options: MessageEditOptions) => Promise<unknown>;
  guildId: null | string;
  message: Message | undefined;
  responseId: null | string;
}) => {
  if (
    message === undefined ||
    responseId === null ||
    !(await isFeedbackEnabled(guildId))
  ) {
    return;
  }

  try {
    const options = { components: [buildFeedbackRow(responseId, askerId)] };
    await (edit === undefined ? message.edit(options) : edit(message, options));
  } catch (error) {
    logger.warn(`Failed attaching feedback buttons\n${String(error)}`, {
      guildId: guildId ?? undefined,
    });
  }
};
