import { describe, expect, test } from 'vitest';

import { getCalendarComponent } from '@/modules/calendar/components/components.js';
import { currentAndComing } from '@/modules/calendar/utils/events.js';
import { labels } from '@/translations/labels.js';

const event = (name: string, starts: string, ends = starts) => ({
  ends,
  name,
  starts,
});

const events = [
  event('Колоквиумска недела', '2027-01-09', '2027-01-16'),
  event('Настава', '2026-11-23', '2027-01-12'),
  event('Неработен ден', '2026-12-08'),
  event('Неработен ден', '2027-01-06'),
  event('Неработен ден', '2027-01-07'),
];

const names = (today: string) =>
  currentAndComing(events, today).current.map(({ name }) => name);

const textOf = (today: string) =>
  JSON.stringify(getCalendarComponent(events, today).toJSON());

describe('the academic calendar', () => {
  test('splits what is under way from what comes, joining days in a row', () => {
    expect(currentAndComing(events, '2026-12-22')).toEqual({
      coming: [
        event('Неработен ден', '2027-01-06', '2027-01-07'),
        event('Колоквиумска недела', '2027-01-09', '2027-01-16'),
      ],
      current: [event('Настава', '2026-11-23', '2027-01-12')],
    });
  });

  test('counts the first and the last day of an event', () => {
    expect(names('2027-01-09')).toEqual(['Настава', 'Колоквиумска недела']);
    expect(names('2027-01-16')).toEqual(['Колоквиумска недела']);
    expect(names('2027-01-17')).toEqual([]);
  });

  test('shows the dates, with the start of a coming event at midnight in Skopje', () => {
    const text = textOf('2026-12-22');
    const start =
      Temporal.Instant.from('2027-01-09T00:00:00+01:00').epochMilliseconds /
      1_000;

    expect(text).toContain(`**Настава**  •  ${labels.until} 12.01.2027`);
    expect(text).toContain(
      `**Колоквиумска недела**  •  09.01.2027 – 16.01.2027  •  <t:${start}:R>`,
    );
  });

  test('says when an event ends today and when nothing is left', () => {
    expect(textOf('2027-01-12')).toContain(
      `**Настава**  •  ${labels.lastDayToday}`,
    );
    expect(textOf('2028-01-01').split(labels.noEvents)).toHaveLength(3);
  });
});
