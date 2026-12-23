import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  LabelBuilder,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
} from 'discord.js';

import { createCard, sectionDivider } from '@/common/components/card.js';
import {
  truncateButtonLabel,
  truncateComponentText,
} from '@/common/utils/limits.js';
import { MAX_THREAD_NAME_LENGTH } from '@/modules/ticket/utils/constants.js';
import { ticketCreateComponents } from '@/translations/components.js';
import { emojis } from '@/translations/emojis.js';
import { labels } from '@/translations/labels.js';
import {
  ticketMessageFunctions,
  ticketMessages,
} from '@/translations/tickets.js';

import { type Ticket } from '../schemas/Ticket.js';

export const TICKET_CREATE_MODAL_ID = 'ticketCreateModal';
export const TICKET_TITLE_FIELD = 'title';
export const TICKET_DESCRIPTION_FIELD = 'description';
export const TICKET_CLOSE_CONFIRM_ACTION = 'confirm';

// A message holds five rows of five buttons.
const MAX_TICKET_BUTTONS = 25;

const buildTicketCreateButtons = (
  ticketTypes: Ticket[],
  startIndex: number,
) => {
  const buttons = [];

  for (let index = startIndex; index < startIndex + 5; index++) {
    const ticketType = ticketTypes[index];

    if (ticketType === undefined) {
      break;
    }

    const button = new ButtonBuilder()
      .setCustomId(`ticketCreate:${ticketType.id}`)
      .setStyle(ButtonStyle.Secondary);
    const emoji = emojis[(index + 1).toString()];

    // The number matches the panel's list; past 10 there is no emoji for it.
    if (emoji === undefined) {
      button.setLabel(truncateButtonLabel(`${index + 1}. ${ticketType.name}`));
    } else {
      button
        .setLabel(truncateButtonLabel(ticketType.name.trim()) || `${index + 1}`)
        .setEmoji(emoji);
    }

    buttons.push(button);
  }

  return buttons;
};

export const getTicketCreateComponents = (ticketTypes: Ticket[]) => {
  const components = [];

  const shownTypes = ticketTypes.slice(0, MAX_TICKET_BUTTONS);

  for (let index = 0; index < shownTypes.length; index += 5) {
    const row = new ActionRowBuilder<ButtonBuilder>();
    const buttons = buildTicketCreateButtons(shownTypes, index);

    row.addComponents(buttons);
    components.push(row);
  }

  return components;
};

export const getTicketPanelComponent = (ticketTypes: Ticket[]) => {
  const ticketList = ticketTypes
    .map(({ description, name }, index) => {
      const prefix = `${index + 1}. **${name}**`;
      return description ? `${prefix}: ${description}` : prefix;
    })
    .join('\n');

  return createCard()
    .addTextDisplayComponents((textDisplay) =>
      textDisplay.setContent(
        truncateComponentText(
          ticketMessageFunctions.ticketSendMessage(ticketList),
        ),
      ),
    )
    .addSeparatorComponents(sectionDivider())
    .addActionRowComponents(getTicketCreateComponents(ticketTypes));
};

export const getTicketCreateModal = (ticketTypeId: string) =>
  new ModalBuilder()
    .setCustomId(`${TICKET_CREATE_MODAL_ID}:${ticketTypeId}`)
    .setTitle(ticketCreateComponents.title)
    .addLabelComponents(
      new LabelBuilder()
        .setLabel(ticketCreateComponents.titleLabel)
        .setTextInputComponent(
          new TextInputBuilder()
            .setCustomId(TICKET_TITLE_FIELD)
            .setPlaceholder(ticketCreateComponents.titlePlaceholder)
            .setStyle(TextInputStyle.Short)
            .setRequired(true)
            .setMaxLength(MAX_THREAD_NAME_LENGTH),
        ),
      new LabelBuilder()
        .setLabel(ticketCreateComponents.descriptionLabel)
        .setTextInputComponent(
          new TextInputBuilder()
            .setCustomId(TICKET_DESCRIPTION_FIELD)
            .setPlaceholder(ticketCreateComponents.placeholder)
            .setStyle(TextInputStyle.Paragraph)
            .setRequired(true)
            .setMaxLength(2_000),
        ),
    );

export const getTicketCloseButtonId = (ticketId: string) =>
  `ticketClose:${ticketId}`;

const getTicketCloseComponents = (ticketId: string) => {
  const row = new ActionRowBuilder<ButtonBuilder>();
  const button = new ButtonBuilder()
    .setCustomId(getTicketCloseButtonId(ticketId))
    .setLabel(labels.close)
    .setStyle(ButtonStyle.Danger)
    .setEmoji('🔒');

  row.addComponents(button);

  return [row];
};

// Its first text is the header, which maintenance reads back. The owner's text
// is kept apart from it, as it can say anything.
export const getTicketRequestComponent = (
  ticketId: string,
  { description, header }: { description: string; header: string },
) =>
  createCard()
    .addTextDisplayComponents((text) => text.setContent(header))
    .addSeparatorComponents(sectionDivider())
    .addTextDisplayComponents((text) => text.setContent(description))
    .addSeparatorComponents(sectionDivider())
    .addTextDisplayComponents((text) =>
      text.setContent(ticketMessages.ticketRequestHint),
    )
    .addActionRowComponents(getTicketCloseComponents(ticketId));

export const getTicketCloseConfirmComponents = (ticketId: string) => {
  const row = new ActionRowBuilder<ButtonBuilder>();
  const button = new ButtonBuilder()
    .setCustomId(
      `${getTicketCloseButtonId(ticketId)}:${TICKET_CLOSE_CONFIRM_ACTION}`,
    )
    .setLabel(labels.close)
    .setStyle(ButtonStyle.Danger)
    .setEmoji('🔒');

  row.addComponents(button);

  return [row];
};
