import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  heading,
  HeadingLevel,
  subtext,
} from 'discord.js';

import {
  createCard,
  FACT_SEPARATOR,
  sectionDivider,
} from '@/common/components/card.js';
import { labels } from '@/translations/labels.js';

import { type Room } from '../schemas/Room.js';

const floorText = (floor: string) =>
  floor === '0' ? labels.groundFloor : `${labels.floor} ${floor}`;

// `timetable`: the room's page on the timetables site, when it has classes.
export const getRoomComponent = (information: Room, timetable?: string) => {
  const { capacity, description, floor, location, mrbs, name, type } =
    information;
  const card = createCard();

  // Rooms in different buildings share names, so the title says which one.
  const facts = [
    type,
    floor === undefined ? '' : floorText(floor),
    capacity === undefined ? '' : `${capacity} ${labels.seats}`,
  ].filter((fact) => fact.length > 0);

  card.addTextDisplayComponents((textDisplay) =>
    textDisplay.setContent(
      [
        heading(`${name} (${location})`, HeadingLevel.Two),
        ...(facts.length > 0 ? [subtext(facts.join(FACT_SEPARATOR))] : []),
      ].join('\n'),
    ),
  );

  if (description !== undefined) {
    card.addTextDisplayComponents((textDisplay) =>
      textDisplay.setContent(description),
    );
  }

  const links = [
    [labels.timetable, timetable],
    [labels.mrbs, mrbs],
  ] as const;
  const buttons = links.flatMap(([label, url]) =>
    url === undefined
      ? []
      : [
          new ButtonBuilder()
            .setLabel(label)
            .setURL(url)
            .setStyle(ButtonStyle.Link),
        ],
  );

  if (buttons.length > 0) {
    card
      .addSeparatorComponents(sectionDivider())
      .addActionRowComponents(
        new ActionRowBuilder<ButtonBuilder>().addComponents(buttons),
      );
  }

  return card;
};
