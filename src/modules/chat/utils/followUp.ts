import {
  type ActionRow,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ComponentType,
  type Message,
  type MessageActionRowComponent,
} from 'discord.js';

import { logger } from '@/common/logger/index.js';
import { errorCategory } from '@/common/utils/safeError.js';

import { beginChatOperations, conversationPrivacyKey } from './privacy.js';
import { fetchFollowUps, type FollowUpOptions } from './requests.js';

export const FOLLOW_UP_BUTTON_ID = 'chatFollowUp';
// Discord allows five rows, and the feedback buttons take one.
const MAX_FOLLOW_UPS = 4;
// The label is the question that gets asked, so a longer one is left out, not cut.
const MAX_LABEL_LENGTH = 80;

const isFollowUpRow = (row: Message['components'][number]): boolean =>
  row.type === ComponentType.ActionRow &&
  row.components.some(
    (component) =>
      'customId' in component &&
      component.customId?.startsWith(`${FOLLOW_UP_BUTTON_ID}:`) === true,
  );

const actionRows = ({ components }: Pick<Message, 'components'>) =>
  components.filter(
    (row): row is ActionRow<MessageActionRowComponent> =>
      row.type === ComponentType.ActionRow,
  );

export const followUpRows = (message: Pick<Message, 'components'>) =>
  actionRows(message).filter((row) => isFollowUpRow(row));

export const rowsWithoutFollowUps = (message: Pick<Message, 'components'>) =>
  actionRows(message).filter((row) => !isFollowUpRow(row));

// One question per row, so that long ones stay readable on phones.
export const buildFollowUpRows = (
  questions: readonly string[],
  askerId: string,
) =>
  questions
    .filter((question) => question.length <= MAX_LABEL_LENGTH)
    .slice(0, MAX_FOLLOW_UPS)
    .map((question, index) =>
      new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder()
          .setCustomId(`${FOLLOW_UP_BUTTON_ID}:${index}:${askerId}`)
          .setLabel(question)
          .setStyle(ButtonStyle.Secondary),
      ),
    );

// Runs after the answer is finished, on its own: it never delays or breaks it.
export const attachFollowUps = async (
  message: Message | undefined,
  askerId: string,
  options: FollowUpOptions,
): Promise<void> => {
  if (message === undefined) {
    return;
  }
  const finish = beginChatOperations([
    askerId,
    conversationPrivacyKey(options.conversationId),
  ]);
  if (finish === null) {
    return;
  }

  try {
    const rows = buildFollowUpRows(await fetchFollowUps(options), askerId);
    if (rows.length === 0) {
      return;
    }
    // The answer may have been rated in the meantime; keep its current buttons.
    const current = await message.fetch(true);
    await current.edit({
      components: [...rowsWithoutFollowUps(current), ...rows],
    });
  } catch (error) {
    logger.warn(`Failed attaching follow-ups (${errorCategory(error)})`, {
      guildId: message.guildId ?? undefined,
    });
  } finally {
    finish();
  }
};
