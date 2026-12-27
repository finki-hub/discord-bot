import {
  ButtonBuilder,
  ButtonStyle,
  heading,
  HeadingLevel,
  subtext,
  time,
  TimestampStyles,
} from 'discord.js';

import {
  createCard,
  FACT_SEPARATOR,
  sectionDivider,
} from '@/common/components/card.js';
import { translateTerm } from '@/translations/dictionaries.js';
import { labels } from '@/translations/labels.js';

import type { CalendarEvent } from '../schemas/CalendarEvent.js';

import { currentAndComing, todayInSkopje } from '../utils/events.js';

const CALENDAR_URL =
  'https://finki.ukim.mk/studii-2/akademski-resursi-i-raspored/akademski-kalendar/';

// The most coming events the card lists.
const COMING_SHOWN = 8;

const formatDate = (date: string) => date.split('-').toReversed().join('.');

// "in 3 days", which Discord writes in the reader's language and keeps right.
const relativeTime = (date: Temporal.PlainDate) =>
  time(
    date.toZonedDateTime('Europe/Skopje').epochMilliseconds / 1_000,
    TimestampStyles.RelativeTime,
  );

const currentLine = ({ ends, name }: CalendarEvent, today: string) =>
  ends === today
    ? `- **${translateTerm(name)}**${FACT_SEPARATOR}${labels.lastDayToday}`
    : `- **${translateTerm(name)}**${FACT_SEPARATOR}${labels.until} ${formatDate(ends)}`;

const comingLine = ({ ends, name, starts }: CalendarEvent) => {
  const days =
    starts === ends
      ? formatDate(starts)
      : `${formatDate(starts)} – ${formatDate(ends)}`;

  return `- **${translateTerm(name)}**${FACT_SEPARATOR}${days}${FACT_SEPARATOR}${relativeTime(Temporal.PlainDate.from(starts))}`;
};

export const getCalendarComponent = (
  events: readonly CalendarEvent[],
  today = todayInSkopje(),
) => {
  const { coming, current } = currentAndComing(events, today);
  const sections = [
    [labels.now, current.map((event) => currentLine(event, today))],
    [labels.next, coming.slice(0, COMING_SHOWN).map(comingLine)],
  ] as const;
  const card = createCard().addTextDisplayComponents((textDisplay) =>
    textDisplay.setContent(
      `${heading(labels.academicCalendar, HeadingLevel.Two)}\n${subtext(labels.undergraduateStudies)}`,
    ),
  );

  for (const [label, lines] of sections) {
    card
      .addSeparatorComponents(sectionDivider())
      .addTextDisplayComponents((textDisplay) =>
        textDisplay.setContent(
          [
            heading(label, HeadingLevel.Three),
            ...(lines.length > 0 ? lines : [labels.noEvents]),
          ].join('\n'),
        ),
      );
  }

  return card
    .addSeparatorComponents(sectionDivider())
    .addActionRowComponents((actionRow) =>
      actionRow.addComponents(
        new ButtonBuilder()
          .setLabel(labels.wholeCalendar)
          .setURL(CALENDAR_URL)
          .setStyle(ButtonStyle.Link),
      ),
    );
};
