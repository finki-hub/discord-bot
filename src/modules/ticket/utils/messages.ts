import type { AnyThreadChannel, Message } from 'discord.js';

import {
  TICKET_REQUEST_FOOTER,
  TICKET_REQUEST_MARKER,
  TICKET_START_LOOKBACK_LIMIT,
} from './constants.js';

const OWNER_REGEX = /^ <@(?<owner>\d+)>/u;

export const isHumanMessage = (message: Message): boolean =>
  !message.author.bot && !message.system;

// Older modal tickets carry the footer embed; newer ones carry a text marker.
// Role mentions are not a reliable signal: Discord and the role cache can both
// drop them, and an unrecognized ticket is deleted as abandoned.
export const isTicketRequest = (message: Message): boolean =>
  message.author.bot &&
  (message.content.includes(TICKET_REQUEST_MARKER) ||
    message.embeds.some(
      (embed) => embed.footer?.text === TICKET_REQUEST_FOOTER,
    ));

const byTime = (a: Message, b: Message) =>
  a.createdTimestamp - b.createdTimestamp;

// Who opened the ticket: the request header names them. The older tickets
// without one start with their first message. The last marker counts, since the
// title before it is the owner's own text.
const getTicketOwnerId = (earliest: Message[]): string | undefined => {
  for (const { author, content } of earliest) {
    const marker = author.bot ? content.lastIndexOf(TICKET_REQUEST_MARKER) : -1;

    if (marker !== -1) {
      return OWNER_REGEX.exec(
        content.slice(marker + TICKET_REQUEST_MARKER.length),
      )?.groups?.['owner'];
    }
  }

  return earliest.find((message) => isHumanMessage(message))?.author.id;
};

export type TicketMentions = {
  roles: string[];
  users: string[];
};

// Whose turn it is to write: the owner when somebody else wrote last, else the
// staff, also when nobody has written since the request.
export const getAwaitedMentions = async (
  thread: AnyThreadChannel,
  staffRoles: string[],
): Promise<TicketMentions> => {
  const [first, last] = await Promise.all([
    thread.messages.fetch({
      after: thread.id,
      limit: TICKET_START_LOOKBACK_LIMIT,
    }),
    thread.messages.fetch({ limit: TICKET_START_LOOKBACK_LIMIT }),
  ]);
  const earliest = first.values().toArray().toSorted(byTime);
  const latestHuman = [
    ...earliest,
    ...last.values().toArray().toSorted(byTime),
  ].findLast((message) => isHumanMessage(message));
  const ownerId = getTicketOwnerId(earliest);

  return latestHuman === undefined ||
    ownerId === undefined ||
    latestHuman.author.id === ownerId
    ? { roles: staffRoles, users: [] }
    : { roles: [], users: [ownerId] };
};
