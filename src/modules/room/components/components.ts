import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  heading,
  HeadingLevel,
  hyperlink,
  subtext,
} from 'discord.js';

import {
  createCard,
  FACT_SEPARATOR,
  sectionDivider,
} from '@/common/components/card.js';
import { type Staff } from '@/modules/staff/schemas/Staff.js';
import { translateTerm } from '@/translations/dictionaries.js';
import { labels } from '@/translations/labels.js';

import { type Room } from '../schemas/Room.js';

const floorText = (floor: string) =>
  floor === '0' ? labels.groundFloor : `${labels.floor} ${floor}`;

type RoomExtras = {
  // Whose office it is.
  staff?: Array<Pick<Staff, 'name' | 'profile'>>;
  // The room's page on the timetables site, when it has classes.
  timetable?: string | undefined;
};

export const getRoomComponent = (
  information: Room,
  { staff = [], timetable }: RoomExtras = {},
) => {
  const { capacity, description, floor, location, mrbs, name, type } =
    information;
  const card = createCard();

  // Rooms in different buildings share names, so the title says which one.
  const facts = [
    translateTerm(type),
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

  if (staff.length > 0) {
    const names = staff.map(({ name: staffName, profile }) =>
      profile === undefined ? staffName : hyperlink(staffName, profile),
    );

    card.addTextDisplayComponents((textDisplay) =>
      textDisplay.setContent(`**${labels.staff}:** ${names.join(', ')}`),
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
