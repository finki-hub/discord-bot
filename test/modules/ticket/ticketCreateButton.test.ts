import { type ButtonInteraction, ChannelType, MessageFlags } from 'discord.js';
import { expect, test, vi } from 'vitest';

import { execute } from '@/modules/ticket/commands/button/ticketCreate.js';
import { ticketMessageFunctions } from '@/translations/tickets.js';

const { findActiveTicket } = vi.hoisted(() => ({
  findActiveTicket: vi.fn<() => Promise<undefined | { url: string }>>(),
}));

vi.mock('@/modules/ticket/utils/tickets.js', () => ({ findActiveTicket }));
vi.mock('@/common/services/channels.js', () => ({
  getChannel: () => ({ type: ChannelType.GuildText }),
}));
vi.mock('@/configuration/bot/index.js', () => ({
  getTicketingProperty: async () => true,
  getTicketProperty: async () => ({
    id: 'support',
    name: 'Поддршка',
    roles: ['9'],
  }),
}));

const press = async () => {
  const reply = vi.fn<(payload: unknown) => Promise<void>>(async () => {});
  const showModal = vi.fn<(modal: unknown) => Promise<void>>(async () => {});
  await execute(
    {
      guild: { id: 'guild' },
      reply,
      showModal,
    } as unknown as ButtonInteraction,
    ['support'],
  );

  return { reply, showModal };
};

test('links the open ticket instead of showing the form', async () => {
  findActiveTicket.mockResolvedValue({ url: 'https://discord.com/1' });
  const { reply, showModal } = await press();

  expect(showModal).not.toHaveBeenCalled();
  expect(reply).toHaveBeenCalledExactlyOnceWith({
    content: ticketMessageFunctions.ticketExisting('https://discord.com/1'),
    flags: MessageFlags.Ephemeral,
  });
});

test('shows the form without an open ticket', async () => {
  findActiveTicket.mockResolvedValue(undefined);
  const { reply, showModal } = await press();

  expect(showModal).toHaveBeenCalledOnce();
  expect(reply).not.toHaveBeenCalled();
});
