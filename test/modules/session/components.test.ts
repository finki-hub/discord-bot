import { describe, expect, test } from 'vitest';

import { getSessionComponent } from '@/modules/session/components/components.js';
import { labels } from '@/translations/labels.js';

describe('the session card', () => {
  test.each([
    ['2025/2026 Зимски - Втор Колоквиум', labels.midtermSchedule],
    ['2025/2026 Јуни', labels.examSessionSchedule],
  ])('says what kind of schedule %s is', (name, label) => {
    const text = JSON.stringify(
      getSessionComponent(name, 'https://data.finki-hub.com/file').toJSON(),
    );

    expect(text).toContain(String.raw`## ${name}\n${label}"`);
  });
});
