import type { CaptureExceptionOptions } from 'posthog-node';

import { ChannelType } from 'discord.js';
import { createHash } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

import { logger } from '@/common/logger/index.js';
import {
  analyticsDistinctId,
  captureException,
  cardDetailsOutcome,
  initAnalytics,
  shutdownAnalytics,
  trackCardDetails,
  trackCommandInvoked,
  trackDataReloadFailed,
  trackInteraction,
  trackLifecycle,
  trackMessageAnswered,
} from '@/common/services/analytics.js';

const discordUserHash = createHash('sha256')
  .update('test-saltdiscord-user')
  .digest('hex');

const errorStackPattern = /^Error: error\n {4}at /u;
const providerErrorStackPattern = /^ProviderError: error\n {4}at /u;

type CaptureExceptionMock = (
  error: Error,
  options: CaptureExceptionOptions,
) => void;

const postHog = vi.hoisted(() => ({
  capture: vi.fn<(event: unknown) => void>(),
  captureException: vi.fn<CaptureExceptionMock>(),
  shutdown: vi.fn<() => Promise<void>>(async () => {}),
}));

vi.mock('posthog-node', () => ({
  PostHog: class {
    capture = postHog.capture;
    captureException = postHog.captureException;
    shutdown = postHog.shutdown;
  },
}));

test('Winston leaves fatal exceptions to the owned safe process handlers', () => {
  expect(
    logger.transports.every((transport) => !transport.handleExceptions),
  ).toBe(true);
});

describe('analytics exception capture', () => {
  beforeEach(() => {
    vi.stubEnv('POSTHOG_KEY', 'test-key');
    vi.stubEnv('POSTHOG_SALT', 'test-salt');
    vi.stubGlobal('__APP_REVISION__', undefined);
    postHog.capture.mockClear();
    postHog.captureException.mockClear();
    postHog.shutdown.mockClear();
    initAnalytics();
  });

  afterEach(async () => {
    await shutdownAnalytics();
  });

  test('uses SDK exception capture without exposing the original message', () => {
    vi.stubGlobal('__APP_REVISION__', 'a'.repeat(40));
    const error = Object.defineProperty(
      new Error('provider-secret global_limit=100'),
      'name',
      { value: 'ProviderError' },
    );
    captureException(error, 'discord-user', {
      command: 'chat query command',
      surface: 'interaction',
    });
    expect(postHog.capture).not.toHaveBeenCalled();
    expect(postHog.captureException).toHaveBeenCalledOnce();
    const [capturedError, options] =
      postHog.captureException.mock.calls[0] ?? [];
    expect(capturedError).toBeInstanceOf(Error);
    expect(capturedError).toMatchObject({
      message: 'error',
      name: 'ProviderError',
    });
    expect(capturedError?.stack).toMatch(providerErrorStackPattern);
    expect(capturedError?.stack).not.toContain('provider-secret');
    expect(options).toEqual({
      distinctId: discordUserHash,
      options: { process_person_profile: false },
      properties: {
        $exception_fingerprint: 'none:chat query command:error',
        app_revision: 'a'.repeat(40),
        command: 'chat query command',
        error_type: 'error',
        service: 'discord-bot',
        surface: 'interaction',
      },
    });
  });

  test.each([
    ['a'.repeat(40), 'a'.repeat(40)],
    [undefined, undefined],
    ['', undefined],
    ['a'.repeat(39), undefined],
    ['a'.repeat(41), undefined],
    ['A'.repeat(40), undefined],
    ['g'.repeat(40), undefined],
    [`${'a'.repeat(40)}\n`, undefined],
    [42, undefined],
  ])('attaches only a validated build revision: %s', (revision, expected) => {
    vi.stubGlobal('__APP_REVISION__', revision);
    vi.stubEnv('APP_REVISION', 'c'.repeat(40));
    const extraProps = {
      app_revision: 'b'.repeat(40),
      message: 'private-message-sentinel',
      args: 'private-args-sentinel',
    };
    const chatProps = {
      ...extraProps,
      channel: null,
      command: 'ask',
      guildId: null,
      surface: 'dm',
    };
    trackCommandInvoked('discord-user', chatProps);
    trackMessageAnswered('discord-user', { ...chatProps, responseId: null });
    trackInteraction('discord-user', {
      ...extraProps,
      command: 'ask',
      durationMs: 12,
      errorType: 'ProviderError',
      module: 'chat',
      outcome: 'error',
      surface: 'dm',
      type: 'chat',
    });
    trackLifecycle('ready', { ...extraProps, guildCount: 2, memberCount: 3 });
    captureException(new Error('private-error-sentinel'), null, chatProps);

    const revisionProps =
      expected === undefined ? {} : { app_revision: expected };
    const distinctId = discordUserHash;
    expect(postHog.capture.mock.calls).toEqual(
      [
        {
          distinctId,
          event: 'command_invoked',
          options: { process_person_profile: false },
          properties: {
            channel_kind: 'other',
            command: 'ask',
            guild_id: null,
            service: 'discord-bot',
            surface: 'dm',
            ...revisionProps,
          },
        },
        {
          distinctId,
          event: 'message_answered',
          options: { process_person_profile: false },
          properties: {
            channel_kind: 'other',
            command: 'ask',
            guild_id: null,
            response_id: null,
            service: 'discord-bot',
            surface: 'dm',
            ...revisionProps,
          },
        },
        {
          distinctId,
          event: 'interaction',
          options: { process_person_profile: false },
          properties: {
            command: 'ask',
            duration_ms: 12,
            error_type: 'ProviderError',
            module: 'chat',
            outcome: 'error',
            service: 'discord-bot',
            surface: 'dm',
            type: 'chat',
            ...revisionProps,
          },
        },
        {
          distinctId: 'discord-bot',
          event: 'ready',
          options: { process_person_profile: false },
          properties: {
            guild_count: 2,
            member_count: 3,
            service: 'discord-bot',
            ...revisionProps,
          },
        },
      ].map((event) => [event]),
    );
    expect(postHog.captureException).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        message: 'error',
        name: 'Error',
        stack: expect.stringMatching(errorStackPattern) as unknown,
      }),
      {
        distinctId: 'discord-bot',
        options: { process_person_profile: false },
        properties: {
          $exception_fingerprint: 'none:unknown:error',
          command: 'unknown',
          error_type: 'error',
          service: 'discord-bot',
          surface: 'unknown',
          ...revisionProps,
        },
      },
    );
    const captured = JSON.stringify([
      postHog.capture.mock.calls,
      postHog.captureException.mock.calls,
    ]);
    expect(captured).not.toContain('private-');
    expect(captured).not.toContain('test-key');
    expect(captured).not.toContain('test-salt');
  });

  test('keeps exception capture fail-open', () => {
    const debug = vi.spyOn(logger, 'debug');
    vi.stubGlobal('__APP_REVISION__', 'a'.repeat(40));
    postHog.captureException.mockImplementationOnce(() => {
      throw new Error('SDK failure');
    });
    expect(() => {
      captureException(new Error('private-error-sentinel'), null);
    }).not.toThrow();
    expect(debug).toHaveBeenCalledExactlyOnceWith(
      'Failed capturing exception in PostHog',
    );
  });
});

describe('analytics privacy', () => {
  beforeEach(() => {
    vi.stubEnv('POSTHOG_KEY', 'test-key');
    vi.stubEnv('POSTHOG_SALT', 'test-salt');
    vi.stubGlobal('__APP_REVISION__', undefined);
    postHog.capture.mockClear();
    postHog.captureException.mockClear();
    initAnalytics();
  });

  afterEach(async () => {
    await shutdownAnalytics();
  });

  test('stays disabled without a key even when a revision is present', async () => {
    await shutdownAnalytics();
    vi.stubEnv('POSTHOG_KEY', '');
    vi.stubGlobal('__APP_REVISION__', 'a'.repeat(40));
    initAnalytics();
    trackLifecycle('ready');
    captureException(new Error('private-error-sentinel'), null);
    expect(postHog.capture).not.toHaveBeenCalled();
    expect(postHog.captureException).not.toHaveBeenCalled();
  });

  test.each([
    [ChannelType.DM, 'guild', 'dm'],
    [ChannelType.GroupDM, null, 'dm'],
    [ChannelType.GuildText, 'guild', 'guild_text'],
    [ChannelType.PublicThread, 'guild', 'thread'],
    [ChannelType.PrivateThread, 'guild', 'thread'],
    [ChannelType.AnnouncementThread, 'guild', 'thread'],
    [ChannelType.GuildVoice, 'guild', 'other'],
    [null, null, 'other'],
    [null, 'guild', 'other'],
  ])(
    'sends the channel kind %s (guild %s) as %s, never the channel ID',
    (type, guildId, kind) => {
      trackCommandInvoked('discord-user', {
        channel: type === null ? null : { type },
        command: 'ask',
        guildId,
        surface: 'reply',
      });
      expect(postHog.capture).toHaveBeenCalledOnce();
      const [event] = postHog.capture.mock.calls[0] ?? [];
      const { properties } = event as { properties: Record<string, unknown> };
      expect(properties['channel_kind']).toBe(kind);
      expect(properties).not.toHaveProperty('channel_id');
    },
  );

  test('fingerprints exceptions by phase, command and category', () => {
    captureException(new TypeError('private-error-sentinel'), null, {
      phase: 'event_handler',
    });
    captureException(new Error('private-error-sentinel'), 'discord-user', {
      command: 'Prompt context command',
      surface: 'reply',
    });
    expect(
      postHog.captureException.mock.calls.map(
        ([, options]) =>
          (options.properties as Record<string, unknown> | undefined)?.[
            '$exception_fingerprint'
          ],
      ),
    ).toStrictEqual([
      'event_handler:none:type_error',
      'none:Prompt context command:error',
    ]);
  });

  test('derives the distinct ID shared with the chat API only with a salt', () => {
    expect(analyticsDistinctId('discord-user')).toBe(discordUserHash);
    vi.stubEnv('POSTHOG_SALT', '');
    expect(analyticsDistinctId('discord-user')).toBeNull();
  });

  test('derives no distinct ID while analytics is off', async () => {
    await shutdownAnalytics();
    expect(analyticsDistinctId('discord-user')).toBeNull();
  });
});

describe('analytics shutdown', () => {
  test('bounds the wait below the docker stop grace period', async () => {
    vi.stubEnv('POSTHOG_KEY', 'test-key');
    vi.stubEnv('POSTHOG_SALT', 'test-salt');
    postHog.shutdown.mockClear();
    initAnalytics();
    await shutdownAnalytics();
    expect(postHog.shutdown).toHaveBeenCalledExactlyOnceWith(2_000);
  });

  test('overlapping shutdowns wait for the same flush', async () => {
    vi.stubEnv('POSTHOG_KEY', 'test-key');
    vi.stubEnv('POSTHOG_SALT', 'test-salt');
    postHog.shutdown.mockClear();
    const flush = Promise.withResolvers<undefined>();
    postHog.shutdown.mockReturnValueOnce(flush.promise);
    initAnalytics();

    const settled: string[] = [];
    const first = shutdownAnalytics();
    const second = (async () => {
      await shutdownAnalytics();
      settled.push('second');
    })();
    await Promise.resolve();
    expect(settled).toStrictEqual([]);

    flush.resolve(undefined);
    await Promise.all([first, second]);
    expect(settled).toStrictEqual(['second']);
    expect(postHog.shutdown).toHaveBeenCalledOnce();
  });
});

describe('card details analytics', () => {
  beforeEach(() => {
    vi.stubEnv('POSTHOG_KEY', 'test-key');
    vi.stubEnv('POSTHOG_SALT', 'test-salt');
    vi.stubGlobal('__APP_REVISION__', undefined);
    postHog.capture.mockClear();
    initAnalytics();
  });

  afterEach(async () => {
    await shutdownAnalytics();
  });

  test('maps what came back to an outcome', () => {
    expect(cardDetailsOutcome(null)).toBe('unavailable');
    expect(cardDetailsOutcome(false)).toBe('empty');
    expect(cardDetailsOutcome(true)).toBe('ok');
  });

  test('records the card, source, outcome and duration under a hashed user', () => {
    trackCardDetails('discord-user', {
      card: 'staff',
      durationMs: 840,
      outcome: 'ok',
      source: 'mcp',
    });

    expect(postHog.capture).toHaveBeenCalledWith({
      distinctId: createHash('sha256')
        .update('test-saltdiscord-user')
        .digest('hex'),
      event: 'card_details',
      options: { process_person_profile: false },
      properties: {
        card: 'staff',
        duration_ms: 840,
        outcome: 'ok',
        service: 'discord-bot',
        source: 'mcp',
      },
    });
  });
});

describe('interaction events', () => {
  beforeEach(() => {
    vi.stubEnv('POSTHOG_KEY', 'test-key');
    vi.stubEnv('POSTHOG_SALT', 'test-salt');
    vi.stubGlobal('__APP_REVISION__', undefined);
    postHog.capture.mockClear();
    initAnalytics();
  });

  afterEach(async () => {
    await shutdownAnalytics();
  });

  const base = {
    command: 'faq',
    durationMs: 3,
    module: 'faq',
    surface: 'guild',
  } as const;

  test('sends the outcome and the item that was shown', () => {
    trackInteraction('discord-user', {
      ...base,
      item: 'Студентска служба',
      outcome: 'ok',
      type: 'chat',
    });
    trackInteraction('discord-user', {
      ...base,
      outcome: 'not_found',
      type: 'chat',
    });

    expect(postHog.capture.mock.calls[0]?.[0]).toMatchObject({
      properties: { item: 'Студентска служба', outcome: 'ok' },
    });
    expect(postHog.capture.mock.calls[1]?.[0]).toMatchObject({
      properties: { outcome: 'not_found' },
    });
    expect(postHog.capture.mock.calls[1]?.[0]).not.toHaveProperty(
      'properties.item',
    );
  });

  test('sends a failed data reload under no user', () => {
    trackDataReloadFailed('staff', 'parse');

    expect(postHog.capture).toHaveBeenCalledExactlyOnceWith({
      distinctId: 'discord-bot',
      event: 'data_reload_failed',
      options: { process_person_profile: false },
      properties: { dataset: 'staff', service: 'discord-bot', stage: 'parse' },
    });
  });

  test('skips successful autocomplete interactions', () => {
    trackInteraction('discord-user', {
      ...base,
      outcome: 'ok',
      type: 'autocomplete',
    });
    expect(postHog.capture).not.toHaveBeenCalled();
  });

  test('still sends failed autocomplete interactions', () => {
    trackInteraction('discord-user', {
      ...base,
      errorType: 'TimeoutError',
      outcome: 'error',
      type: 'autocomplete',
    });
    expect(postHog.capture).toHaveBeenCalledOnce();
    expect(postHog.capture.mock.calls[0]?.[0]).toMatchObject({
      event: 'interaction',
      properties: {
        error_type: 'TimeoutError',
        outcome: 'error',
        type: 'autocomplete',
      },
    });
  });

  test.each(['button', 'chat', 'context', 'modal'] as const)(
    'still sends successful %s interactions',
    (type) => {
      trackInteraction('discord-user', { ...base, outcome: 'ok', type });
      expect(postHog.capture).toHaveBeenCalledOnce();
    },
  );
});
