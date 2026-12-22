import { describe, expect, test } from 'vitest';

import { getStaffComponent } from '@/modules/staff/components/components.js';
import { StaffSchema } from '@/modules/staff/schemas/Staff.js';
import { toConsultations } from '@/modules/staff/utils/consultations.js';
import { labels } from '@/translations/labels.js';

const slot = (
  date: string,
  day: string,
  start: string,
  end: string,
  location = 'ТМФ 209',
) => ({ date, day, end, location, start });

describe('consultations', () => {
  test('are ordered from today on, joining back-to-back slots in one room', () => {
    const consultations = toConsultations(
      [
        slot('2026-11-23', 'понеделник', '12:00', '13:00'),
        slot('2026-11-19', 'четврток', '11:00', '12:00'),
        slot('2026-11-19', 'четврток', '10:00', '11:00'),
        slot('2026-11-18', 'среда', '12:00', '13:00'),
        slot('2026-11-23', 'понеделник', '13:00', '14:00', 'Online'),
      ],
      '2026-11-19',
    );

    expect(
      consultations.map(
        ({ date, from, room, to }) => `${date} ${from}-${to} ${room}`,
      ),
    ).toEqual([
      '19-11-2026 10:00-12:00 ТМФ 209',
      '23-11-2026 12:00-13:00 ТМФ 209',
      '23-11-2026 13:00-14:00 Online',
    ]);
  });
});

describe('the staff card consultations', () => {
  const staff = StaffSchema.parse({
    active: true,
    cabinet: '209',
    email: 'vesna.dimitrova@finki.ukim.mk',
    id: 1,
    name: 'Весна Димитрова',
    position: 'Редовен професор',
    title: 'д-р',
  });
  const textOf = (consultations: Parameters<typeof getStaffComponent>[1]) =>
    JSON.stringify(getStaffComponent(staff, consultations).toJSON());

  test('list each coming consultation', () => {
    const text = textOf({
      slots: [
        {
          date: '19-11-2026',
          day: 'четврток',
          from: '10:00',
          room: 'ТМФ 209',
          to: '12:00',
        },
      ],
    });

    expect(text).toContain(labels.consultations);
    expect(text).toContain('**четврток 19.11.** 10:00–12:00 · ТМФ 209');
  });

  test('link an online consultation and say when stale slots were read', () => {
    const text = textOf({
      readAt: '12.12. во 21:40',
      slots: [
        {
          date: '19-11-2026',
          day: 'четврток',
          from: '10:00',
          link: 'https://teams.microsoft.com/l/a',
          room: 'Online',
          to: '12:00',
        },
      ],
    });

    expect(text).toContain(
      `Online · [${labels.onlineLink}](<https://teams.microsoft.com/l/a>)`,
    );
    expect(text).toContain('12.12. во 21:40');
  });

  test('say when none are scheduled, and leave the section out when unknown', () => {
    expect(textOf({ slots: [] })).toContain(labels.noConsultations);
    expect(textOf(null)).not.toContain(labels.noConsultations);
  });
});

describe('a staff member without an email', () => {
  test('parses from null, a blank or no value, and the card leaves it out', () => {
    const base = {
      active: true,
      id: 1,
      name: 'Мануел Трајчев',
      position: 'Демонстратор',
      title: 'дипл. инж.',
    };

    for (const email of [null, '', '  ', undefined]) {
      expect(StaffSchema.parse({ ...base, email }).email).toBeUndefined();
    }

    const text = JSON.stringify(
      getStaffComponent(StaffSchema.parse(base)).toJSON(),
    );

    expect(text).not.toContain(labels.email);
    expect(text).not.toContain('mailto:');
  });

  test('refuses a value that is not an email', () => {
    expect(() =>
      StaffSchema.parse({
        active: true,
        email: 'not an email',
        id: 1,
        name: 'Име',
        position: 'Доцент',
        title: 'д-р',
      }),
    ).toThrow();
  });
});

describe('the photo of a staff member', () => {
  const base = {
    active: true,
    id: 1,
    name: 'Име',
    position: 'Доцент',
    title: '',
  };

  test('is shown beside the name', () => {
    const photo = 'https://finki.ukim.mk/photo.jpg';
    const text = JSON.stringify(
      getStaffComponent(StaffSchema.parse({ ...base, photo })).toJSON(),
    );

    expect(text).toContain(photo);
    expect(text).toContain(String.raw`## Име\n-# Доцент`);
  });

  test('is left out when its address is bad', () => {
    expect(
      StaffSchema.parse({ ...base, photo: 'not a url' }).photo,
    ).toBeUndefined();
  });
});
