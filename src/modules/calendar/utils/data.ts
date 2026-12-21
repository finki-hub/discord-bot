import {
  loadDirectusItems,
  schedulePeriodicReload,
} from '@/common/utils/data.js';

import {
  type CalendarEvent,
  CalendarEventSchema,
} from '../schemas/CalendarEvent.js';

const state: { events: CalendarEvent[] | null } = {
  events: null,
};

export const reloadCalendar = async () => {
  await loadDirectusItems({
    collection: 'academic_calendar',
    fields: ['ends', 'name', 'starts'],
    // The undergraduate calendar. The master's one repeats most of its events.
    filter: { cycle: { _eq: 'first' } },
    label: 'calendar',
    onLoaded: (data: CalendarEvent[]) => {
      state.events = data;
    },
    schema: CalendarEventSchema.array(),
  });
};

export const startPeriodicReload = () => {
  schedulePeriodicReload({
    label: 'calendar',
    reload: reloadCalendar,
  });
};

// Null until the calendar was read once.
export const getCalendar = (): CalendarEvent[] | null => state.events;
