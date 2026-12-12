import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

const sdk = vi.hoisted(() => ({
  callTool: vi.fn<() => Promise<unknown>>(),
  headers: [] as unknown[],
}));

/* eslint-disable class-methods-use-this, @typescript-eslint/no-extraneous-class -- stand-ins for the SDK's classes, constructed with `new` */
vi.mock('@modelcontextprotocol/sdk/client/index.js', () => ({
  Client: class {
    callTool = sdk.callTool;
    close = async () => {};
    connect = async () => {};
  },
}));

vi.mock('@modelcontextprotocol/sdk/client/streamableHttp.js', () => ({
  StreamableHTTPClientTransport: class {
    constructor(_url: URL, options: { requestInit: { headers: unknown } }) {
      sdk.headers.push(options.requestInit.headers);
    }
  },
}));
/* eslint-enable class-methods-use-this, @typescript-eslint/no-extraneous-class -- end of the SDK stand-ins */

vi.mock('@/configuration/environment.js', () => ({
  getPubapiApiKey: () => 'fmcp_token',
  getPubapiUrl: () => 'https://pubapi.example/mcp',
}));

const { getConsultations } =
  await import('@/modules/staff/utils/consultations.js');

const slots = [
  {
    Classroom: 'ТМФ 209',
    dateFormatted: '15-12-2026',
    Day: 'вторник',
    TimeFrom: '10:00',
    TimeTo: '11:00',
  },
];

describe('getConsultations', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(
      Temporal.Instant.from('2026-12-14T08:00:00Z').epochMilliseconds,
    );
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  test('sends the bearer token and keeps the last slots when pubapi fails', async () => {
    sdk.callTool.mockResolvedValueOnce({
      content: [{ text: JSON.stringify(slots), type: 'text' }],
    });
    const fresh = await getConsultations('Ристе Стојанов');

    vi.setSystemTime(
      Temporal.Instant.from('2026-12-14T09:00:00Z').epochMilliseconds,
    );
    sdk.callTool.mockRejectedValueOnce(new Error('pubapi is down'));
    const fallback = await getConsultations('Ристе Стојанов');

    expect(sdk.headers[0]).toEqual({ Authorization: 'Bearer fmcp_token' });
    expect(fresh).toHaveLength(1);
    expect(fallback).toEqual(fresh);
  });

  test('is unknown when pubapi fails before anything was read', async () => {
    sdk.callTool.mockRejectedValueOnce(new Error('pubapi is down'));

    await expect(getConsultations('Петре Ламески')).resolves.toBeNull();
  });
});
