import {
  type AnyThreadChannel,
  type APIMessageTopLevelComponent,
  ComponentType,
  type Message,
} from 'discord.js';

import { getTicketCloseButtonId } from '../components/components.js';
import {
  TICKET_REQUEST_FOOTER,
  TICKET_REQUEST_MARKERS,
  TICKET_START_LOOKBACK_LIMIT,
} from './constants.js';

const OWNER_REGEX = /^ <@(?<owner>\d+)>/u;
const ROLE_REGEX = /<@&(?<role>\d+)>/gu;

// Where the last header marker of any language ends, since a server can change its
// language while a ticket is open, or null without one.
const ticketMarkerEnd = (content: string): null | number => {
  const ends = Object.values(TICKET_REQUEST_MARKERS)
    .filter((marker) => content.includes(marker))
    .map((marker) => content.lastIndexOf(marker) + marker.length);

  return ends.length === 0 ? null : Math.max(...ends);
};

export const isHumanMessage = (message: Message): boolean =>
  !message.author.bot && !message.system;

export const hasTicketCloseButton = (
  message: Message,
  customId: string,
): boolean =>
  message.author.bot &&
  message.components
    .flatMap((component) =>
      component.type === ComponentType.Container
        ? component.components
        : [component],
    )
    .some(
      (component) =>
        component.type === ComponentType.ActionRow &&
        component.components.some(
          (child) => 'customId' in child && child.customId === customId,
        ),
    );

// Older modal tickets carry the footer embed; newer ones carry a text marker, and
// a card that is recognized by its close button should the marker be deleted.
// Role mentions are not a reliable signal: Discord and the role cache can both
// drop them, and an unrecognized ticket is deleted as abandoned.
export const isTicketRequest = (message: Message): boolean =>
  message.author.bot &&
  (ticketMarkerEnd(message.content) !== null ||
    hasTicketCloseButton(message, getTicketCloseButtonId(message.channelId)) ||
    message.embeds.some(
      (embed) => embed.footer?.text === TICKET_REQUEST_FOOTER,
    ));

const byTime = (a: Message, b: Message) =>
  a.createdTimestamp - b.createdTimestamp;

const disableIn = <T extends APIMessageTopLevelComponent>(component: T): T => {
  if (component.type === ComponentType.Container) {
    return {
      ...component,
      components: component.components.map((child) =>
        child.type === ComponentType.ActionRow ? disableIn(child) : child,
      ),
    };
  }

  return component.type === ComponentType.ActionRow
    ? {
        ...component,
        components: component.components.map((child) => ({
          ...child,
          disabled: true,
        })),
      }
    : component;
};

// The message as it is, but with its buttons disabled.
export const disableButtons = (
  message: Message,
): APIMessageTopLevelComponent[] =>
  message.components.map((component) => disableIn(component.toJSON()));

// Who the ticket is from and to, as its header says. The bot can also repeat
// what the owner wrote, so only the line before the card counts, or in a ticket
// from before the cards the message with the close button. The last marker
// counts, since there the title before it is the owner's text too.
const readTicketHeader = (thread: AnyThreadChannel, earliest: Message[]) => {
  const customId = getTicketCloseButtonId(thread.id);
  const index = earliest.findIndex((message) =>
    hasTicketCloseButton(message, customId),
  );
  const request = earliest[index];
  const header =
    request?.components[0]?.type === ComponentType.Container
      ? earliest.slice(0, index).find((message) => isTicketRequest(message))
      : request;
  const content = header?.content ?? '';
  const markerEnd = ticketMarkerEnd(content);

  if (markerEnd === null) {
    return null;
  }

  const text = content.slice(markerEnd);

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
// staff, also when nobody has written since the request. Nobody when there is no
// header to tell, since a mention lets people into the ticket.
export const getAwaitedMentions = async (
  thread: AnyThreadChannel,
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

  if (header?.ownerId === undefined) {
    return { roles: [], users: [] };
  }

  const { ownerId, roles } = header;

  return latestHuman === undefined || latestHuman.author.id === ownerId
    ? { roles, users: [] }
    : { roles: [], users: [ownerId] };
};
