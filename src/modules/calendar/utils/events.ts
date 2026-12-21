import type { CalendarEvent } from '../schemas/CalendarEvent.js';

const dayAfter = (date: string) =>
  Temporal.PlainDate.from(date).add({ days: 1 }).toString();

export const todayInSkopje = () =>
  Temporal.Now.plainDateISO('Europe/Skopje').toString();

// The events from today on by date, under way or still to come, with one
// that goes on the next day under the same name joined into one: the calendar
// lists the two days of Christmas apart.
export const currentAndComing = (
  events: readonly CalendarEvent[],
  today = todayInSkopje(),
) => {
  const sorted = events.toSorted(
    (left, right) =>
      Temporal.PlainDate.compare(left.starts, right.starts) ||
      Temporal.PlainDate.compare(left.ends, right.ends),
  );
  const joined: CalendarEvent[] = [];

  for (const event of sorted) {
    const index = joined.findIndex(
      ({ ends, name }) =>
        name === event.name && dayAfter(ends) === event.starts,
    );
    const previous = joined[index];

    if (previous === undefined) {
      joined.push(event);
    } else {
      joined[index] = { ...previous, ends: event.ends };
    }
  }

  return {
    coming: joined.filter(({ starts }) => starts > today),
    current: joined.filter(
      ({ ends, starts }) => starts <= today && ends >= today,
    ),
  };
};
