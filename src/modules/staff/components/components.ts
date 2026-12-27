import {
  ActionRowBuilder,
  blockQuote,
  ButtonBuilder,
  ButtonStyle,
  type ContainerBuilder,
  heading,
  HeadingLevel,
  hyperlink,
  italic,
  strikethrough,
  subtext,
  TextDisplayBuilder,
} from 'discord.js';

import {
  createCard,
  FACT_SEPARATOR,
  sectionDivider,
} from '@/common/components/card.js';
import { isButtonUrl } from '@/common/utils/limits.js';
import { readAtText } from '@/common/utils/meetingLink.js';
import {
  type Consultation,
  type Consultations,
} from '@/modules/staff/utils/consultations.js';
import { translateTerm } from '@/translations/dictionaries.js';
import { labels } from '@/translations/labels.js';

import { type Staff } from '../schemas/Staff.js';

// One consultation as "**среда 25.11.** 16:00–18:00 · ТМФ 320".
const consultationLine = ({
  date,
  day,
  from,
  link,
  room,
  to,
}: Consultation) => {
  const dayAndMonth = date.split('-', 2).join('.');
  const when = `**${translateTerm(day)} ${dayAndMonth}.**`;

  return [
    `${when} ${from}–${to}`,
    room.length > 0 ? room : undefined,
    link === undefined ? undefined : hyperlink(labels.onlineLink, `<${link}>`),
  ]
    .filter((part) => part !== undefined)
    .join(' · ');
};

// The most consultations the card lists before "+N".
const CONSULTATIONS_SHOWN = 20;

const consultationLines = (consultations: Consultation[]) => {
  const lines = consultations
    .slice(0, CONSULTATIONS_SHOWN)
    .map((consultation) => consultationLine(consultation));
  const rest = consultations.length - CONSULTATIONS_SHOWN;

  return rest > 0 ? [...lines, `(+${rest})`] : lines;
};

// The name with the title and position under it, beside the photo.
const addHeader = (containerBuilder: ContainerBuilder, information: Staff) => {
  const { active, name, photo, position, title } = information;
  const role = [title, position]
    .filter((text) => text.trim().length > 0)
    .map((text) => translateTerm(text))
    .join(FACT_SEPARATOR);
  const header = new TextDisplayBuilder().setContent(
    [
      heading(active ? name : strikethrough(name), HeadingLevel.Two),
      ...(role.length > 0 ? [subtext(role)] : []),
      ...(active ? [] : [blockQuote(`:x: ${italic(labels.retired)}`)]),
    ].join('\n'),
  );

  if (photo === undefined || !isButtonUrl(photo)) {
    containerBuilder.addTextDisplayComponents(header);
    return;
  }

  containerBuilder.addSectionComponents((section) =>
    section
      .addTextDisplayComponents(header)
      .setThumbnailAccessory((thumbnail) =>
        thumbnail.setURL(photo).setDescription(name),
      ),
  );
};

// The most courses the card names before "(+N)".
const COURSES_SHOWN = 10;

const coursesText = (courses: string[]) => {
  const shown = courses.slice(0, COURSES_SHOWN).join(', ');
  const rest = courses.length - COURSES_SHOWN;

  return rest > 0 ? `${shown} (+${rest})` : shown;
};

// What the card shows beside the staff list.
type StaffExtras = {
  // The coming ones, an empty list for none scheduled, or null when unknown
  // (the card then keeps only the link).
  consultations?: Consultations | null;
  // The names of the courses the staff member teaches.
  courses?: string[];
  // Their page on the timetables site, when they have classes.
  timetable?: string | undefined;
};

export const getStaffComponent = (
  information: Staff,
  { consultations = null, courses = [], timetable }: StaffExtras = {},
) => {
  const containerBuilder = createCard();

  addHeader(containerBuilder, information);

  const facts: string[] = [];

  if (information.cabinet !== undefined) {
    facts.push(`**${labels.cabinet}:** ${information.cabinet}`);
  }

  if (information.email !== undefined) {
    const email = hyperlink(information.email, `mailto:${information.email}`);

    facts.push(`**${labels.email}:** ${email}`);
  }

  if (courses.length > 0) {
    facts.push(`**${labels.courses}:** ${coursesText(courses)}`);
  }

  if (facts.length > 0) {
    containerBuilder
      .addSeparatorComponents(sectionDivider())
      .addTextDisplayComponents((textDisplay) =>
        textDisplay.setContent(facts.join('\n')),
      );
  }

  if (consultations !== null) {
    const lines = [
      ...(consultations.slots.length > 0
        ? consultationLines(consultations.slots)
        : [labels.noConsultations]),
      ...(consultations.readAt === undefined
        ? []
        : [
            subtext(
              `${labels.consultationsStale} ${readAtText(consultations.readAt)}.`,
            ),
          ]),
    ];

    containerBuilder
      .addSeparatorComponents(sectionDivider())
      .addTextDisplayComponents((textDisplay) =>
        textDisplay.setContent(
          `${heading(labels.consultations, HeadingLevel.Three)}\n${lines.join('\n')}`,
        ),
      );
  }

  const actionRow = new ActionRowBuilder<ButtonBuilder>();

  if (information.profile !== undefined) {
    actionRow.addComponents(
      new ButtonBuilder()
        .setLabel(labels.profile)
        .setURL(information.profile)
        .setStyle(ButtonStyle.Link),
    );
  }

  if (timetable !== undefined) {
    actionRow.addComponents(
      new ButtonBuilder()
        .setLabel(labels.timetable)
        .setURL(timetable)
        .setStyle(ButtonStyle.Link),
    );
  }

  if (information.courses !== undefined) {
    actionRow.addComponents(
      new ButtonBuilder()
        .setLabel(labels.courses)
        .setURL(information.courses)
        .setStyle(ButtonStyle.Link),
    );
  }

  if (information.consultations !== undefined) {
    actionRow.addComponents(
      new ButtonBuilder()
        .setLabel(labels.consultations)
        .setURL(information.consultations)
        .setStyle(ButtonStyle.Link),
    );
  }

  if (actionRow.components.length > 0) {
    containerBuilder
      .addSeparatorComponents(sectionDivider())
      .addActionRowComponents(actionRow);
  }

  return containerBuilder;
};
