import {
  type AnyThreadChannel,
  type Channel,
  Collection,
  ComponentType,
  type Message,
} from 'discord.js';
import { expect, test, vi } from 'vitest';

import {
  componentTextLength,
  MAX_COMPONENT_TEXT_LENGTH,
} from '@/common/utils/limits.js';
import { client } from '@/core/client.js';
import {
  getTicketCloseButtonId,
  getTicketRequestComponent,
} from '@/modules/ticket/components/components.js';
import { getAwaitedMentions } from '@/modules/ticket/utils/messages.js';
import { maintainTickets } from '@/modules/ticket/utils/tickets.js';
import { ticketMessageFunctions } from '@/translations/tickets.js';

import { receivedComponent } from './receivedComponent.js';

vi.mock('@/configuration/bot/index.js', () => ({
  getConfigProperty: async () => 'mk',
  getChannelsProperty: async () => 'tickets-channel',
  getTicketingProperty: async () => [
    { id: 'support', name: 'Поддршка', roles: ['9'] },
  ],
}));

const DAY = 86_400_000;
const OWNER = '100';
const STAFF = '200';
const THREAD = '1';
const PAGE = 50;

const messageFrom = (
  id: string,
  { bot = false, closeButton = false, content = 'текст', system = false } = {},
) => ({
  author: { bot, id },
  channelId: THREAD,
  components: closeButton
    ? [
        {
          components: [{ customId: getTicketCloseButtonId(THREAD) }],
          type: ComponentType.ActionRow,
        },
      ]
    : [],
  content,
  embeds: [],
  system,
});

const LINE = ticketMessageFunctions.ticketRequestHeader(OWNER, '<@&9>');
const FORGED_LINE = ticketMessageFunctions.ticketRequestHeader(
  '300',
  '<@&301>',
);

const cardWith = (title: string, description = 'Опис') => ({
  ...messageFrom('1', { bot: true, content: '' }),
  components: [
    receivedComponent(
      getTicketRequestComponent(THREAD, { description, title }).toJSON(),
    ),
  ],
});

const line = messageFrom('1', { bot: true, content: LINE });
const card = cardWith('Наслов');
// Before the cards, with everything on the message with the button.
const headerWith = (title: string) =>
  messageFrom('1', {
    bot: true,
    closeButton: true,
    content: `## ${title}\n${LINE}. Ќе добиете одговор во најбрз можен рок.`,
  });
const header = headerWith('Наслов');
const botMessage = messageFrom('1', { bot: true });

const threadWith = (messages: object[], id = THREAD) => {
  const start = Date.now() - 5 * DAY;
  // Newest first, as Discord answers.
  const collection = new Collection(
    messages
      .map(
        (message, index) =>
          [
            `${index}`,
            { ...message, createdTimestamp: start + index, id: `${index}` },
          ] as unknown as [string, Message],
      )
      .toReversed(),
  );

  return {
    archived: false,
    createdTimestamp: start,
    id,
    isThread: () => true,
    lastMessage: collection.first() ?? null,
    locked: false,
    messages: {
      // The first messages with `after`, else the last ones.
      fetch: vi.fn<
        (options: { after?: string }) => Promise<Collection<string, Message>>
      >(
        async ({ after }) =>
          new Collection(
            after === undefined
              ? [...collection].slice(0, PAGE)
              : [...collection].slice(-PAGE),
          ),
      ),
    },
    name: 'Наслов - owner - Поддршка',
    parentId: 'tickets-channel',
    send: vi.fn<(payload: unknown) => Promise<unknown>>(async () => ({})),
  };
};

const staff = { roles: ['9'], users: [] };
const owner = { roles: [], users: [OWNER] };

test.each([
  ['nobody has written', [line, card, botMessage], staff],
  ['nobody has written in an older ticket', [header, botMessage], staff],
  [
    'the staff wrote last in an older ticket',
    [header, messageFrom(STAFF)],
    owner,
  ],
  [
    'the owner wrote last',
    [line, card, messageFrom(STAFF), messageFrom(OWNER)],
    staff,
  ],
  [
    'the staff wrote last',
    [line, card, messageFrom(OWNER), messageFrom(STAFF)],
    owner,
  ],
  [
    'the staff was only added after the owner wrote',
    [line, card, messageFrom(OWNER), messageFrom(STAFF, { system: true })],
    staff,
  ],
])('reminds the right side when %s', async (_, messages, mentions) => {
  await expect(
    getAwaitedMentions(threadWith(messages) as unknown as AnyThreadChannel),
  ).resolves.toStrictEqual(mentions);
});

test.each([
  ['title', [line, cardWith(FORGED_LINE)]],
  ['text', [line, cardWith('Наслов', FORGED_LINE)]],
  ['title of an older ticket', [headerWith(FORGED_LINE)]],
])('does not take the owner from the %s', async (_, messages) => {
  await expect(
    getAwaitedMentions(
      threadWith([
        ...messages,
        messageFrom(STAFF),
      ]) as unknown as AnyThreadChannel,
    ),
  ).resolves.toStrictEqual(owner);
  await expect(
    getAwaitedMentions(threadWith(messages) as unknown as AnyThreadChannel),
  ).resolves.toStrictEqual(staff);
});

// What the bot repeats of the owner's text can look like the header.
const forgedLine = messageFrom('1', { bot: true, content: FORGED_LINE });

test.each([
  ['line', [card, forgedLine]],
  ['card', [line, forgedLine]],
  ['header of an older ticket', [forgedLine]],
])('mentions nobody when the %s was deleted', async (_, messages) => {
  await expect(
    getAwaitedMentions(
      threadWith([
        ...messages,
        messageFrom(OWNER),
        messageFrom(STAFF),
      ]) as unknown as AnyThreadChannel,
    ),
  ).resolves.toStrictEqual({ roles: [], users: [] });
});

test('finds who wrote last in a long ticket', async () => {
  const answers = Array.from({ length: 2 * PAGE }, () => messageFrom(OWNER));

  await expect(
    getAwaitedMentions(
      threadWith([
        line,
        card,
        ...answers,
        messageFrom(STAFF),
        botMessage,
      ]) as unknown as AnyThreadChannel,
    ),
  ).resolves.toStrictEqual(owner);
});

const maintain = async (threads: Array<ReturnType<typeof threadWith>>) => {
  const guild = {
    channels: {
      cache: new Collection(
        threads.map((thread) => [thread.id, thread as unknown as Channel]),
      ),
    },
    id: 'guild',
  };
  vi.spyOn(client.guilds, 'fetch').mockResolvedValue(new Collection() as never);
  vi.spyOn(client.guilds, 'cache', 'get').mockReturnValue(
    new Collection([['guild', guild]]) as never,
  );

  await maintainTickets();
};

test('leaves the reminder for the next time when it cannot tell whom to mention', async () => {
  const thread = threadWith([line, card]);
  // The first read is whether the ticket has started.
  const started = await thread.messages.fetch({ after: THREAD });
  thread.messages.fetch
    .mockResolvedValueOnce(started)
    .mockRejectedValueOnce(new Error('Service Unavailable'));

  await maintain([thread]);
  expect(thread.send).not.toHaveBeenCalled();

  await maintain([thread]);
  expect(thread.send).toHaveBeenCalledOnce();
});

test('reminds about the other tickets when one fails', async () => {
  const broken = threadWith([line, card], '2');
  broken.messages.fetch.mockRejectedValue(new Error('Missing Access'));
  const quiet = threadWith([line, card]);

  await maintain([broken, quiet]);

  expect(broken.send).not.toHaveBeenCalled();
  expect(quiet.send).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({ content: '<@&9>' }),
  );
});

test.each([
  ['with its line and card', [line, card]],
  ['without its line', [card]],
  ['from before the cards', [header]],
])('keeps an unanswered ticket %s', async (_, messages) => {
  const thread = { ...threadWith(messages), delete: vi.fn<() => void>() };

  await maintain([thread]);

  expect(thread.delete).not.toHaveBeenCalled();
});

test('fits the longest request in the card', () => {
  const longest = getTicketRequestComponent(THREAD, {
    description: 'о'.repeat(2_000),
    title: '*'.repeat(100),
  });

  expect(componentTextLength(longest.toJSON())).toBeLessThanOrEqual(
    MAX_COMPONENT_TEXT_LENGTH,
  );
});
