import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

import { getStaffComponent } from '@/modules/staff/components/components.js';
import { StaffSchema } from '@/modules/staff/schemas/Staff.js';
import {
  getStaff,
  getStaffTimetable,
  reloadStaff,
} from '@/modules/staff/utils/data.js';
import { labels } from '@/translations/labels.js';

const row = {
  active: true,
  id: 21,
  name: 'Верица Бакева Смиљкова',
  position: 'Редовен професор',
  title: 'д-р',
};

const link = `https://timetables.finki-hub.com/?view=teacher&entity=${encodeURIComponent('Верица Бакева')}`;

const stubDirectus = (slots: () => Response) => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) =>
      url.includes('/timetable_slots')
        ? slots()
        : Response.json({ data: [row, { ...row, id: 22 }] }),
    ),
  );
};

const timetables = () => getStaff().map((staff) => getStaffTimetable(staff));

describe('the timetable of a staff member', () => {
  // Without a saved copy, so a failed read reaches the names in memory.
  beforeEach(() => {
    vi.stubEnv('SNAPSHOT_DIR', '');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  test('is linked by the name in the timetable, and survives a failed read', async () => {
    stubDirectus(() =>
      Response.json({
        data: [
          { staff: [{ staff: 21, teacher: 'Верица Бакева' }] },
          { staff: [] },
        ],
      }),
    );
    await reloadStaff();

    expect(timetables()).toEqual([link, undefined]);

    stubDirectus(() => new Response('', { status: 503 }));

    // The staff themselves could be read.
    await expect(reloadStaff()).resolves.toBeUndefined();
    expect(timetables()).toEqual([link, undefined]);
  });

  test('has a button only when there are classes', () => {
    const staff = StaffSchema.parse(row);
    const textOf = (timetable?: string) =>
      JSON.stringify(getStaffComponent(staff, null, timetable).toJSON());

    expect(textOf(link)).toContain(link);
    expect(textOf(link)).toContain(labels.timetable);
    expect(textOf()).not.toContain(labels.timetable);
  });
});
