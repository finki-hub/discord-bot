import {
  ContainerBuilder,
  SeparatorBuilder,
  SeparatorSpacingSize,
} from 'discord.js';

// The FINKI Hub blue every card carries.
export const CARD_COLOR = 0x31_3d_9e;

// Between short facts that share a line.
export const FACT_SEPARATOR = '  •  ';

export const createCard = () =>
  new ContainerBuilder().setAccentColor(CARD_COLOR);

// The line between two sections of a card.
export const sectionDivider = () =>
  new SeparatorBuilder()
    .setDivider(true)
    .setSpacing(SeparatorSpacingSize.Small);
