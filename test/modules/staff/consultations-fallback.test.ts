import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

const sdk = vi.hoisted(() => ({
  callTool: vi.fn<() => Promise<unknown>>(),
  calls: [] as unknown[],
  urls: [] as string[],
}));

/* eslint-disable class-methods-use-this, @typescript-eslint/no-extraneous-class -- stand-ins for the SDK's classes, constructed with `new` */
vi.mock('@modelcontextprotocol/sdk/client/index.js', () => ({
  Client: class {
    callTool = async (request: unknown) => {
      sdk.calls.push(request);

      return sdk.callTool();
    };
    close = async () => {};
    connect = async () => {};
  },
}));

vi.mock('@modelcontextprotocol/sdk/client/streamableHttp.js', () => ({
  StreamableHTTPClientTransport: class {
    constructor(url: URL) {
      sdk.urls.push(url.href);
    }
  },
}));
/* eslint-enable class-methods-use-this, @typescript-eslint/no-extraneous-class -- end of the SDK stand-ins */

vi.mock('@/configuration/environment.js', () => ({
  getMcpUrl: () => 'https://mcp.example/mcp',
}));

const { getConsultations } =
  await import('@/modules/staff/utils/consultations.js');

const staff = {
  consultations: {
    slots: [
      {
        date: '2026-12-15',
        day: 'вторник',
        end: '11:00',
        location: 'ТМФ 209',
        start: '10:00',
      },
    ],
    url: 'https://consultations.finki.ukim.mk/display/riste.stojanov',
  },
  name: 'Ристе Стојанов',
};

describe('getConsultations', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(
      Temporal.Instant.from('2026-12-14T08:00:00Z').epochMilliseconds,
    );
    // Fake timers leave Temporal on the real clock, so pin today too.
    vi.spyOn(Temporal.Now, 'plainDateISO').mockReturnValue(
      Temporal.PlainDate.from('2026-12-14'),
    );
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  test('asks the MCP server and keeps the last slots when it fails', async () => {
    sdk.callTool.mockResolvedValueOnce({
      content: [{ text: JSON.stringify(staff), type: 'text' }],
    });
    const fresh = await getConsultations('Ристе Стојанов');

    vi.setSystemTime(
      Temporal.Instant.from('2026-12-14T09:00:00Z').epochMilliseconds,
    );
    sdk.callTool.mockRejectedValueOnce(new Error('MCP is down'));
    const fallback = await getConsultations('Ристе Стојанов');

    expect(sdk.urls[0]).toBe('https://mcp.example/mcp');
    expect(sdk.calls[0]).toEqual({
      arguments: { include: ['consultations'], name: 'Ристе Стојанов' },
      name: 'get_staff',
    });
    expect(fresh).toEqual({
      slots: [
        {
          date: '15-12-2026',
          day: 'вторник',
          from: '10:00',
          room: 'ТМФ 209',
          to: '11:00',
        },
      ],
    });
    expect(fallback).toEqual(fresh);
  });

  test('is unknown when the MCP server fails before anything was read', async () => {
    sdk.callTool.mockRejectedValueOnce(new Error('MCP is down'));

    await expect(getConsultations('Петре Ламески')).resolves.toBeNull();
  });
});
