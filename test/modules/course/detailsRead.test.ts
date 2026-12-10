import { afterEach, describe, expect, test, vi } from 'vitest';

import { getCourseDetails } from '@/modules/course/utils/details.js';

const respond = (body: unknown) => Promise.resolve(Response.json(body));

const stubDirectus = (degreePrograms: unknown) => {
  vi.stubGlobal('fetch', async (url: string) =>
    url.includes('/items/courses?')
      ? respond({
          data: [
            {
              curricula: [],
              degree_programs: degreePrograms,
              discord_channels: [
                {
                  discord_channel: {
                    channel: 'DS',
                    chat_channel_id: '1',
                    materials_channel_id: null,
                  },
                },
              ],
            },
          ],
        })
      : respond({ data: [] }),
  );
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("reading a course's details", () => {
  test('accepts credits and semesters sent as text', async () => {
    stubDirectus([
      {
        code: 'DS004',
        credits: '7.5',
        program: { accreditation: '2023' },
        semester: '1',
      },
      { code: 'DS004', credits: 'n/a', program: 5, semester: 3 },
    ]);

    const details = await getCourseDetails('Data Science');

    expect(details?.accreditations).toEqual({
      '2023': { codes: ['DS004'], credits: [7.5], semesters: [1] },
    });
  });

  test('keeps the channels when the program links do not parse', async () => {
    stubDirectus('not a list');

    const details = await getCourseDetails('Data Science');

    expect(details?.accreditations).toEqual({});
    expect(details?.channels).toEqual([
      { chat: '1', materials: null, role: 'DS' },
    ]);
  });
});
