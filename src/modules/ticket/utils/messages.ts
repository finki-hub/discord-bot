import {
  type AnyThreadChannel,
  type APIMessageTopLevelComponent,
  ComponentType,
  type Message,
} from 'discord.js';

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

// The header is the first text of the request's card. Before the cards it was the
// message itself.
const getHeaderText = ({ components, content }: Message): string => {
  const card = components.find(
    (component) => component.type === ComponentType.Container,
  );
  const text = card?.components.find(
    (component) => component.type === ComponentType.TextDisplay,
  );

  return text?.content ?? content;
};

// Older modal tickets carry the footer embed; newer ones carry a text marker.
// Role mentions are not a reliable signal: Discord and the role cache can both
// drop them, and an unrecognized ticket is deleted as abandoned.
export const isTicketRequest = (message: Message): boolean =>
  message.author.bot &&
  (getHeaderText(message).includes(TICKET_REQUEST_MARKER) ||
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
        component.components.some((child) => child.customId === customId),
    );

// The message as it is, but with its buttons disabled.
export const disableButtons = (
  message: Message,
): APIMessageTopLevelComponent[] =>
  message.components.map((component) => disableIn(component.toJSON()));

// Who the ticket is from and to, as its header says. Only the header has the
// close button: the bot also posts the owner's text, which can say anything.
// The last marker counts, since the title before it is the owner's text too.
const readTicketHeader = (thread: AnyThreadChannel, earliest: Message[]) => {
  const customId = getTicketCloseButtonId(thread.id);
  const message = earliest.find((candidate) =>
    hasTicketCloseButton(candidate, customId),
  );
  const content = message === undefined ? '' : getHeaderText(message);
  const marker = content.lastIndexOf(TICKET_REQUEST_MARKER);

  if (marker === -1) {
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
