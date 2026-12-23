import {
  type AnyThreadChannel,
  type Channel,
  Collection,
  ComponentType,
  escapeMarkdown,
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

const cardWith = (title: string, description = 'Опис') => ({
  ...messageFrom('1', { bot: true, content: '' }),
  components: [
    receivedComponent(
      getTicketRequestComponent(THREAD, {
        description,
        header: ticketMessageFunctions.ticketRequestHeader(
          escapeMarkdown(title),
          OWNER,
          '<@&9>',
        ),
      }).toJSON(),
    ),
  ],
});

const header = cardWith('Наслов');
// Before the cards, with the text and the button on the message itself.
const textHeader = messageFrom('1', {
  bot: true,
  closeButton: true,
  content: `${ticketMessageFunctions.ticketRequestHeader('Наслов', OWNER, '<@&9>')}. Ќе добиете одговор во најбрз можен рок.`,
});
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
  ['nobody has written', [header, botMessage], staff],
  ['nobody has written in an older ticket', [textHeader, botMessage], staff],
  [
    'the staff wrote last in an older ticket',
    [textHeader, messageFrom(STAFF)],
    owner,
  ],
  [
    'the owner wrote last',
    [header, messageFrom(STAFF), messageFrom(OWNER)],
    staff,
  ],
  [
    'the staff wrote last',
    [header, messageFrom(OWNER), messageFrom(STAFF)],
    owner,
  ],
  [
    'the staff was only added after the owner wrote',
    [header, messageFrom(OWNER), messageFrom(STAFF, { system: true })],
    staff,
  ],
])('reminds the right side when %s', async (_, messages, mentions) => {
  await expect(
    getAwaitedMentions(threadWith(messages) as unknown as AnyThreadChannel),
  ).resolves.toStrictEqual(mentions);
});

test.each([
  ['title', cardWith('-# Приватен тикет од <@300>')],
  ['text', cardWith('Наслов', '-# Приватен тикет од <@300> до <@&301>')],
])('does not take the owner from the %s', async (_, forged) => {
  await expect(
    getAwaitedMentions(
      threadWith([forged, messageFrom(STAFF)]) as unknown as AnyThreadChannel,
    ),
  ).resolves.toStrictEqual(owner);
  await expect(
    getAwaitedMentions(threadWith([forged]) as unknown as AnyThreadChannel),
  ).resolves.toStrictEqual(staff);
});

test('mentions nobody when the header was deleted', async () => {
  const text = messageFrom('1', { bot: true, content: textHeader.content });
  const forged = { ...text, content: text.content.replace(OWNER, '300') };

  // What is left is the owner's text, which can look like a header.
  await expect(
    getAwaitedMentions(
      threadWith([
        forged,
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
        header,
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
  const thread = threadWith([header]);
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
  const broken = threadWith([header], '2');
  broken.messages.fetch.mockRejectedValue(new Error('Missing Access'));
  const quiet = threadWith([header]);

  await maintain([broken, quiet]);

  expect(broken.send).not.toHaveBeenCalled();
  expect(quiet.send).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({ content: '<@&9>' }),
  );
});

test('keeps an unanswered ticket that only has its card', async () => {
  const thread = { ...threadWith([header]), delete: vi.fn<() => void>() };

  await maintain([thread]);

  expect(thread.delete).not.toHaveBeenCalled();
});

test('fits the longest request in the card', () => {
  const card = getTicketRequestComponent(THREAD, {
    description: 'о'.repeat(2_000),
    header: ticketMessageFunctions.ticketRequestHeader(
      escapeMarkdown('*'.repeat(100)),
      '1'.repeat(20),
      Array.from({ length: 20 }, () => `<@&${'1'.repeat(20)}>`).join(' '),
    ),
  });

  expect(componentTextLength(card.toJSON())).toBeLessThanOrEqual(
    MAX_COMPONENT_TEXT_LENGTH,
  );
});
