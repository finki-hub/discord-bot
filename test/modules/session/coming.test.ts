import { beforeEach, describe, expect, test, vi } from 'vitest';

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
const january = {
  ends: '2027-02-12',
  session: '2026/2027 Јануари',
  starts: '2027-01-18',
};

describe('/session coming sessions', () => {
  beforeEach(() => {
    mocks.callMcpTool.mockReset().mockResolvedValue({ coming: [january] });
  });

  test('finds the unpublished session of the same period', async () => {
    await expect(
      getUnpublishedComingSession('2025/2026 Јануари', published),
    ).resolves.toStrictEqual(january);
  });

  test('leaves an older schedule asked for on purpose alone', async () => {
    await expect(
      getUnpublishedComingSession('2024/2025 Јануари', published),
    ).resolves.toBeNull();
    expect(mocks.callMcpTool).not.toHaveBeenCalled();
  });

  test('says nothing about another period or a published session', async () => {
    await expect(
      getUnpublishedComingSession(
        '2025/2026 Зимски - Втор Колоквиум',
        published,
      ),
    ).resolves.toBeNull();
    mocks.callMcpTool.mockResolvedValue({
      coming: [{ ...january, session: '2026/2027 Зимски - Прв Колоквиум' }],
    });
    await expect(
      getUnpublishedComingSession(
        '2026/2027 Зимски - Прв Колоквиум',
        published,
      ),
    ).resolves.toBeNull();
  });

  test('says nothing when the server does not answer', async () => {
    mocks.callMcpTool.mockRejectedValue(new Error('down'));

    await expect(
      getUnpublishedComingSession('2025/2026 Јануари', published),
    ).resolves.toBeNull();
  });
});
