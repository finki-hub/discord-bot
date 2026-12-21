import { beforeEach, describe, expect, test, vi } from 'vitest';

import { getSessionComponent } from '@/modules/session/components/components.js';
import { getUnpublishedComingSession } from '@/modules/session/utils/coming.js';

const mocks = vi.hoisted(() => ({
  callMcpTool: vi.fn<() => Promise<unknown>>(),
}));

vi.mock('@/common/utils/mcp.js', () => ({ callMcpTool: mocks.callMcpTool }));

const published = [
  '2026/2027 Зимски - Прв Колоквиум',
  '2025/2026 Јануари',
  '2025/2026 Зимски - Втор Колоквиум',
  '2024/2025 Јануари',
];
const TODAY = Temporal.PlainDate.from('2026-12-22');
const january = {
  ends: '2027-02-12',
  session: '2026/2027 Јануари',
  starts: '2027-01-18',
};

test('the card says when the coming session is only when given one', () => {
  const card = (coming: null | typeof january) =>
    JSON.stringify(
      getSessionComponent('2025/2026 Јануари', 'https://x.mk', coming).toJSON(),
    );

  expect(card(january)).toContain(
    '2026/2027 Јануари (18.01.2027 – 12.02.2027) уште не е објавен',
  );
  expect(card(null)).not.toContain('уште не е објавен');
});

describe('/session coming sessions', () => {
  beforeEach(() => {
    mocks.callMcpTool.mockReset().mockResolvedValue({ coming: [january] });
  });

  test('finds the unpublished session of the same period', async () => {
    await expect(
      getUnpublishedComingSession('2025/2026 Јануари', published, TODAY),
    ).resolves.toStrictEqual(january);
  });

  test('leaves an older schedule asked for on purpose alone', async () => {
    await expect(
      getUnpublishedComingSession('2024/2025 Јануари', published, TODAY),
    ).resolves.toBeNull();
    expect(mocks.callMcpTool).not.toHaveBeenCalled();
  });

  test('says nothing about another period or a published session', async () => {
    await expect(
      getUnpublishedComingSession(
        '2025/2026 Зимски - Втор Колоквиум',
        published,
        TODAY,
      ),
    ).resolves.toBeNull();
    mocks.callMcpTool.mockResolvedValue({
      coming: [{ ...january, session: '2026/2027 Зимски - Прв Колоквиум' }],
    });
    await expect(
      getUnpublishedComingSession(
        '2026/2027 Зимски - Прв Колоквиум',
        published,
        TODAY,
      ),
    ).resolves.toBeNull();
  });

  test('says nothing about a session months away', async () => {
    await expect(
      getUnpublishedComingSession(
        '2025/2026 Јануари',
        published,
        Temporal.PlainDate.from('2026-10-01'),
      ),
    ).resolves.toBeNull();
  });

  test('says nothing when the server does not answer', async () => {
    mocks.callMcpTool.mockRejectedValue(new Error('down'));

    await expect(
      getUnpublishedComingSession('2025/2026 Јануари', published, TODAY),
    ).resolves.toBeNull();
  });
});
