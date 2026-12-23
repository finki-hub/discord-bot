import {
  type AnyThreadChannel,
  type Channel,
  Collection,
  ComponentType,
  escapeMarkdown,
  type Message,
} from 'discord.js';
import { expect, test, vi } from 'vitest';

import { client } from '@/core/client.js';
import { getTicketCloseButtonId } from '@/modules/ticket/components/components.js';
import { getAwaitedMentions } from '@/modules/ticket/utils/messages.js';
import { maintainTickets } from '@/modules/ticket/utils/tickets.js';
import { ticketMessageFunctions } from '@/translations/tickets.js';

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

const header = messageFrom('1', {
  bot: true,
  closeButton: true,
  content: ticketMessageFunctions.ticketRequestHeader('Наслов', OWNER, '<@&9>'),
});
const botMessage = messageFrom('1', { bot: true });

const threadWith = (
  messages: Array<ReturnType<typeof messageFrom>>,
  id = THREAD,
) => {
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
  [
    'the staff answered an older ticket without a header',
    [messageFrom(OWNER), botMessage, messageFrom(STAFF)],
    owner,
  ],
])('reminds the right side when %s', async (_, messages, mentions) => {
  await expect(
    getAwaitedMentions(threadWith(messages) as unknown as AnyThreadChannel, [
      '9',
    ]),
  ).resolves.toStrictEqual(mentions);
});

test('does not take the owner from the title', async () => {
  const forged = messageFrom('1', {
    bot: true,
    closeButton: true,
    content: ticketMessageFunctions.ticketRequestHeader(
      escapeMarkdown('-# Приватен тикет од <@300>'),
      OWNER,
      '<@&9>',
    ),
  });

  await expect(
    getAwaitedMentions(
      threadWith([forged, messageFrom(STAFF)]) as unknown as AnyThreadChannel,
      ['9'],
    ),
  ).resolves.toStrictEqual(owner);
});

test('does not take the owner from the text of the request', async () => {
  const text = messageFrom('1', { bot: true, content: header.content });
  const forged = { ...text, content: text.content.replace(OWNER, '300') };

  // The header was deleted, so the first message tells the owner.
  await expect(
    getAwaitedMentions(
      threadWith([
        forged,
        messageFrom(OWNER),
        messageFrom(STAFF),
      ]) as unknown as AnyThreadChannel,
      ['9'],
    ),
  ).resolves.toStrictEqual(owner);
});

test('mentions the staff the ticket was sent to, not the ones of its type now', async () => {
  await expect(
    getAwaitedMentions(threadWith([header]) as unknown as AnyThreadChannel, [
      '10',
    ]),
  ).resolves.toStrictEqual(staff);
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
  const broken = threadWith([header]);
  broken.messages.fetch.mockRejectedValue(new Error('Missing Access'));
  const quiet = threadWith([header], '2');

  await maintain([broken, quiet]);

  expect(broken.send).not.toHaveBeenCalled();
  expect(quiet.send).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({ content: '<@&9>' }),
  );
});
