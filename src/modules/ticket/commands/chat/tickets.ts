import { InteractionContextType } from 'discord-api-types/v10';
import {
  type ChatInputCommandInteraction,
  MessageFlags,
  PermissionFlagsBits,
  SlashCommandBuilder,
} from 'discord.js';

import { Role } from '@/common/schemas/Role.js';
import { getTicketingProperty } from '@/configuration/bot/index.js';
import { getTicketPanelComponent } from '@/modules/ticket/components/components.js';
import {
  commandDescriptions,
  commandErrors,
  commandResponses,
  optionDescriptions,
} from '@/translations/commands.js';
import { localizations } from '@/translations/dictionaries.js';

export const name = 'tickets';

export const permissions = {
  permissions: [PermissionFlagsBits.ManageGuild],
  roles: [Role.Administrators],
};

export const data = new SlashCommandBuilder()
  .setName(name)
  .setDescription(commandDescriptions[name])
  .setDescriptionLocalizations(
    localizations((t) => t.commandDescriptions[name]),
  )
  .addChannelOption((option) =>
    option
      .setName('channel')
      .setDescription(optionDescriptions.channel)
      .setDescriptionLocalizations(
        localizations((t) => t.optionDescriptions.channel),
      )
      .setRequired(false),
  )
  .setContexts(InteractionContextType.Guild)
  .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild);

export const execute = async (interaction: ChatInputCommandInteraction) => {
  if (interaction.guild === null) {
    return;
  }

  const channelOption = interaction.options.getChannel('channel');
  const targetChannel =
    channelOption === null
      ? interaction.channel
      : await interaction.guild.channels.fetch(channelOption.id);

  if (
    targetChannel === null ||
    !targetChannel.isTextBased() ||
    targetChannel.isDMBased()
  ) {
    await interaction.editReply(commandErrors.invalidChannel);

    return;
  }

  const tickets = await getTicketingProperty('tickets', interaction.guild.id);

  if (tickets === undefined || tickets.length === 0) {
    await interaction.editReply(commandErrors.noTickets);

    return;
  }

  await targetChannel.send({
    allowedMentions: { parse: [] },
    components: [getTicketPanelComponent(tickets)],
    flags: MessageFlags.IsComponentsV2,
  });

  await interaction.editReply(commandResponses.ticketMessageSent);
};
