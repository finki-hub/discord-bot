import { type AnyThreadChannel, ComponentType, type Message } from 'discord.js';

import { getTicketCloseButtonId } from '../components/components.js';
import {
  TICKET_REQUEST_FOOTER,
  TICKET_REQUEST_MARKER,
  TICKET_START_LOOKBACK_LIMIT,
} from './constants.js';

const OWNER_REGEX = /^ <@(?<owner>\d+)>/u;
const ROLE_REGEX = /<@&(?<role>\d+)>/gu;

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

export const hasTicketCloseButton = (
  message: Message,
  customId: string,
): boolean =>
  message.author.bot &&
  message.components.some(
    (component) =>
      component.type === ComponentType.ActionRow &&
      component.components.some((child) => child.customId === customId),
  );

// Who the ticket is from and to, as its header says. Only the header has the
// close button: the bot also posts the owner's text, which can say anything.
// The last marker counts, since the title before it is the owner's text too.
const readTicketHeader = (thread: AnyThreadChannel, earliest: Message[]) => {
  const customId = getTicketCloseButtonId(thread.id);
  const content = earliest.find((message) =>
    hasTicketCloseButton(message, customId),
  )?.content;
  const marker = content?.lastIndexOf(TICKET_REQUEST_MARKER) ?? -1;

  if (content === undefined || marker === -1) {
    return null;
  }

  const text = content.slice(marker + TICKET_REQUEST_MARKER.length);

  return {
    ownerId: OWNER_REGEX.exec(text)?.groups?.['owner'],
    roles: text
      .matchAll(ROLE_REGEX)
      .map(({ groups }) => groups?.['role'] ?? '')
      .toArray(),
  };
};

export type TicketMentions = {
  roles: string[];
  users: string[];
};

// Whose turn it is to write: the owner when somebody else wrote last, else the
// staff, also when nobody has written since the request. The older tickets
// without a header start with their owner's message, and `typeRoles` are their
// staff.
export const getAwaitedMentions = async (
  thread: AnyThreadChannel,
  typeRoles: string[] = [],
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
  const header = readTicketHeader(thread, earliest);
  const ownerId =
    header === null
      ? earliest.find((message) => isHumanMessage(message))?.author.id
      : header.ownerId;

  return latestHuman === undefined ||
    ownerId === undefined ||
    latestHuman.author.id === ownerId
    ? { roles: header?.roles ?? typeRoles, users: [] }
    : { roles: [], users: [ownerId] };
};
