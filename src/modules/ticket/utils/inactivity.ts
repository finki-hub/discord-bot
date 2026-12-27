import {
  type AnyThreadChannel,
  EmbedBuilder,
  type Message,
  MessageFlags,
  roleMention,
  userMention,
} from 'discord.js';

import { logger } from '@/common/logger/index.js';
import { currentLanguage } from '@/translations/language.js';
import {
  ticketMessageFunctions,
  ticketMessages,
} from '@/translations/tickets.js';

import type { TicketMentions } from './messages.js';

import {
  MAX_TICKET_INACTIVITY_MILLISECONDS,
  TICKET_REMINDER_FOOTERS,
  TICKET_REMINDER_ONE_DAY_MILLISECONDS,
  TICKET_REMINDER_THREE_DAYS_MILLISECONDS,
} from './constants.js';

export type TicketInactivityAction =
  | { daysLeft: number; stage: TicketReminderStage; type: 'remind' }
  | { type: 'close' }
  | { type: 'none' };

export type TicketInactivityContext = {
  lastActivity: number;
  lastReminderStage: null | TicketReminderStage;
  staleReminder: Message | null;
};

export type TicketReminderDetails = {
  baseline: number;
  stage: TicketReminderStage;
};

export type TicketReminderStage = '1d' | '3d';

const TICKET_REMINDER_STAGE_RANK: Record<TicketReminderStage, number> = {
  '1d': 2,
  '3d': 1,
};

export const getDueReminderStage = (
  elapsedMilliseconds: number,
): null | TicketReminderStage => {
  if (
    elapsedMilliseconds >=
    MAX_TICKET_INACTIVITY_MILLISECONDS - TICKET_REMINDER_ONE_DAY_MILLISECONDS
  ) {
    return '1d';
  }

  if (
    elapsedMilliseconds >=
    MAX_TICKET_INACTIVITY_MILLISECONDS - TICKET_REMINDER_THREE_DAYS_MILLISECONDS
  ) {
    return '3d';
  }

  return null;
};

export const getInactivityAction = ({
  lastActivity,
  lastReminderStage,
  now,
}: {
  lastActivity: number;
  lastReminderStage: null | TicketReminderStage;
  now: number;
}): TicketInactivityAction => {
  const elapsed = now - lastActivity;

  if (elapsed >= MAX_TICKET_INACTIVITY_MILLISECONDS) {
    return { type: 'close' };
  }

  const dueStage = getDueReminderStage(elapsed);

  if (dueStage === null) {
    return { type: 'none' };
  }

  if (
    lastReminderStage !== null &&
    TICKET_REMINDER_STAGE_RANK[lastReminderStage] >=
      TICKET_REMINDER_STAGE_RANK[dueStage]
  ) {
    return { type: 'none' };
  }

  const daysLeft = Math.max(
    1,
    Math.ceil(
      (MAX_TICKET_INACTIVITY_MILLISECONDS - elapsed) /
        TICKET_REMINDER_ONE_DAY_MILLISECONDS,
    ),
  );

  return { daysLeft, stage: dueStage, type: 'remind' };
};

// In any language, since a server can change its own while a ticket is open.
const REMINDER_FOOTERS: readonly string[] = Object.values(
  TICKET_REMINDER_FOOTERS,
);

export const isTicketReminder = (
  message: Pick<Message, 'author' | 'embeds'>,
): boolean =>
  message.author.bot &&
  message.embeds.some((embed) =>
    REMINDER_FOOTERS.some((footer) => embed.footer?.text.startsWith(footer)),
  );

export const getReminderDetails = (
  message: Pick<Message, 'author' | 'embeds'>,
): null | TicketReminderDetails => {
  if (!message.author.bot) {
    return null;
  }

  for (const embed of message.embeds) {
    const footer = embed.footer?.text;

    if (footer === undefined) {
      continue;
    }

    const [prefix, stage] = footer.split(' · ', 2);

    if (prefix === undefined || !REMINDER_FOOTERS.includes(prefix)) {
      continue;
    }

    if (stage !== '1d' && stage !== '3d') {
      continue;
    }

    if (embed.timestamp === null) {
      continue;
    }

    let baseline: number;

    try {
      baseline = Temporal.Instant.from(embed.timestamp).epochMilliseconds;
    } catch {
      continue;
    }

    return { baseline, stage };
  }

  return null;
};

const fetchPreviousMessages = async (
  thread: AnyThreadChannel,
  beforeId: string,
): Promise<Message[]> => {
  const messages = await thread.messages.fetch({ before: beforeId, limit: 10 });

  return messages
    .values()
    .toArray()
    .sort((a, b) => b.createdTimestamp - a.createdTimestamp);
};

export const getInactivityContext = async (
  thread: AnyThreadChannel,
): Promise<null | TicketInactivityContext> => {
  let latestMessage = thread.lastMessage;

  if (latestMessage === null) {
    const latestMessages = await thread.messages.fetch({ limit: 1 });
    latestMessage = latestMessages.first() ?? null;
  }

  if (latestMessage === null) {
    return thread.createdTimestamp === null
      ? null
      : {
          lastActivity: thread.createdTimestamp,
          lastReminderStage: null,
          staleReminder: null,
        };
  }

  const details = getReminderDetails(latestMessage);

  if (details !== null) {
    const earlierMessages = await fetchPreviousMessages(
      thread,
      latestMessage.id,
    );
    const newerActivity = earlierMessages.find(
      (message) =>
        !isTicketReminder(message) &&
        message.createdTimestamp > details.baseline,
    );

    if (newerActivity !== undefined) {
      return {
        lastActivity: newerActivity.createdTimestamp,
        lastReminderStage: null,
        staleReminder: latestMessage,
      };
    }

    return {
      lastActivity: details.baseline,
      lastReminderStage: details.stage,
      staleReminder: null,
    };
  }

  if (!isTicketReminder(latestMessage)) {
    return {
      lastActivity: latestMessage.createdTimestamp,
      lastReminderStage: null,
      staleReminder: null,
    };
  }

  const previousMessages = await fetchPreviousMessages(
    thread,
    latestMessage.id,
  );

  for (const message of previousMessages) {
    const previousDetails = getReminderDetails(message);

    if (previousDetails !== null) {
      return {
        lastActivity: previousDetails.baseline,
        lastReminderStage: previousDetails.stage,
        staleReminder: null,
      };
    }

    if (!isTicketReminder(message)) {
      return {
        lastActivity: message.createdTimestamp,
        lastReminderStage: null,
        staleReminder: null,
      };
    }
  }

  return thread.createdTimestamp === null
    ? null
    : {
        lastActivity: thread.createdTimestamp,
        lastReminderStage: null,
        staleReminder: null,
      };
};

export const buildTicketReminder = (
  lastActivity: number,
  stage: TicketReminderStage,
  daysLeft: number,
) =>
  new EmbedBuilder()
    .setDescription(ticketMessageFunctions.ticketInactivityWarning(daysLeft))
    .setFooter({
      text: `${TICKET_REMINDER_FOOTERS[currentLanguage()]} · ${stage} · ${ticketMessages.ticketReminderLastActivity}`,
    })
    .setTimestamp(lastActivity);

export const sendTicketReminder = async (
  thread: AnyThreadChannel,
  {
    daysLeft,
    guildId,
    lastActivity,
    mentions,
    stage,
  }: {
    daysLeft: number;
    guildId: string;
    lastActivity: number;
    mentions: TicketMentions;
    stage: TicketReminderStage;
  },
): Promise<void> => {
  // In the content, because a mention in an embed notifies nobody.
  const content = [
    ...mentions.roles.map((role) => roleMention(role)),
    ...mentions.users.map((user) => userMention(user)),
  ].join(' ');

  try {
    await thread.send({
      allowedMentions: { parse: [], ...mentions },
      embeds: [buildTicketReminder(lastActivity, stage, daysLeft)],
      ...(content === ''
        ? { flags: MessageFlags.SuppressNotifications }
        : { content }),
    });
  } catch (error: unknown) {
    logger.error(
      `Failed sending inactivity reminder for ticket ${thread.id}\n${String(error)}`,
      { guildId },
    );
  }
};
