import { beforeEach, describe, expect, test, vi } from 'vitest';

import { logger } from '@/common/logger/index.js';
import { RoomSchema } from '@/modules/room/schemas/Room.js';
import { StaffSchema } from '@/modules/staff/schemas/Staff.js';

vi.mock('@/common/logger/index.js', () => ({
  logger: { warn: vi.fn<(message: string) => void>() },
}));

const staff = {
  active: true,
  cabinet: null,
  consultations: 'https://example.com/consultations',
  courses: null,
  email: 'ana@example.com',
  id: 7,
  name: 'Ана',
  photo: null,
  position: 'Професор',
  profile: 'https://example.com/ana',
  title: 'д-р',
};
const room = { id: 3, location: 'ТМФ', name: '2', type: 'Лабораторија' };

describe('a row with a bad optional value', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test.each(['consultations', 'courses', 'email', 'profile'] as const)(
    'loses only its %s, and the other rows stay whole',
    (field) => {
      const [bad, good] = StaffSchema.array().parse([
        { ...staff, [field]: 'not valid' },
        staff,
      ]);

      expect(bad).toStrictEqual({
        ...StaffSchema.parse(staff),
        [field]: undefined,
      });
      expect(good).toStrictEqual(StaffSchema.parse(staff));
      expect(logger.warn).toHaveBeenCalledExactlyOnceWith(
        `Left out the invalid ${field} of staff 7`,
      );
    },
  );

  test('loses only the reservation link of a room', () => {
    expect(RoomSchema.parse({ ...room, mrbs: 'not valid' })).toMatchObject({
      mrbs: undefined,
      name: '2',
    });
    expect(logger.warn).toHaveBeenCalledExactlyOnceWith(
      'Left out the invalid mrbs of room 3',
    );
  });

  test('is logged once, not on every reload', () => {
    const row = { ...room, id: 4, mrbs: 'not valid' };
    RoomSchema.parse(row);
    RoomSchema.parse(row);

    expect(logger.warn).toHaveBeenCalledOnce();
  });

  test('is still refused without a required value', () => {
    expect(StaffSchema.safeParse({ ...staff, name: null }).success).toBe(false);
    expect(RoomSchema.safeParse(null).success).toBe(false);
    expect(logger.warn).not.toHaveBeenCalled();
  });
});
