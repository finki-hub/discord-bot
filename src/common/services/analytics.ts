/* eslint-disable camelcase -- PostHog event properties follow its snake_case convention */

import { ChannelType } from 'discord.js';
import { createHash } from 'node:crypto';
import { PostHog } from 'posthog-node';

import type { InteractionOutcome } from '@/common/services/interactionResult.js';

import { logger } from '@/common/logger/index.js';
import { errorCategory } from '@/common/utils/safeError.js';
import {
  getPostHogHost,
  getPostHogKey,
  getPostHogSalt,
} from '@/configuration/environment.js';

const SERVICE = 'discord-bot';

declare const __APP_REVISION__: string | undefined;

const REVISION_PATTERN = /^[a-f0-9]{40}$/u;

const getRevisionProperties = (): { app_revision?: string } =>
  typeof __APP_REVISION__ === 'string' &&
  REVISION_PATTERN.test(__APP_REVISION__)
    ? { app_revision: __APP_REVISION__ }
    : {};

const FALLBACK_DISTINCT_ID = 'discord-bot';

// Hashed Discord users are counted by distinct_id; they get no person profile.
const PERSONLESS = { process_person_profile: false } as const;

// posthog-node waits up to 30s by default; `docker stop` SIGKILLs after 10s.
const SHUTDOWN_TIMEOUT_MS = 2_000;

const state: { client: null | PostHog; shutdown: null | Promise<void> } = {
  client: null,
  shutdown: null,
};

const sanitizeExceptionForCapture = (category: string): Error => {
  const safeError = new Error(category);
  // A nonempty header with zero frames prevents SDK capture-site stack synthesis
  // and source-context enrichment. Deleting the stack is not sufficient.
  // eslint-disable-next-line unicorn/no-error-property-assignment -- Deliberately replace every frame with a fixed categorical header.
  safeError.stack = `Error: ${category}`;
  return safeError;
};

export const initAnalytics = () => {
  const key = getPostHogKey();

  if (key === null) {
    logger.debug('PostHog analytics disabled (no POSTHOG_KEY)');

    return;
  }

  if (getPostHogSalt() === '') {
    logger.warn(
      'PostHog analytics disabled: set POSTHOG_SALT to a non-empty value to enable analytics with privacy-safe hashed user IDs.',
    );

    return;
  }

  state.client = new PostHog(key, {
    disableGeoip: true,
    enableExceptionAutocapture: false,
    host: getPostHogHost(),
  });

  logger.debug('PostHog analytics initialized');
};

// Signal and fatal-error handlers can overlap; they all await the same flush.
export const shutdownAnalytics = async () => {
  const { client } = state;

  if (client !== null) {
    state.client = null;
    state.shutdown = client.shutdown(SHUTDOWN_TIMEOUT_MS);
  }

  await state.shutdown;
};

const hashUserId = (userId: string): string =>
  createHash('sha256')
    .update(getPostHogSalt() + userId)
    .digest('hex');

// The distinct ID analytics uses for a Discord user, for services that report
// the same user (the chat API's LLM analytics). Null when there is no salt.
export const analyticsDistinctId = (userId: string): null | string =>
  state.client === null || getPostHogSalt() === '' ? null : hashUserId(userId);

type ChannelKind = 'dm' | 'guild_text' | 'other' | 'thread';

type ChatEventProps = {
  channel: null | { readonly type: ChannelType };
  command: string;
  guildId: null | string;
  surface: string;
};

const CHANNEL_KINDS = new Map<ChannelType, ChannelKind>([
  [ChannelType.AnnouncementThread, 'thread'],
  [ChannelType.DM, 'dm'],
  [ChannelType.GroupDM, 'dm'],
  [ChannelType.GuildText, 'guild_text'],
  [ChannelType.PrivateThread, 'thread'],
  [ChannelType.PublicThread, 'thread'],
]);

// A DM channel ID is a stable per-user ID, so only the kind of channel is sent.
// An uncached channel can be a DM or a channel of a user-installed app, so its
// kind is unknown.
const channelKind = ({ channel }: ChatEventProps): ChannelKind =>
  channel === null ? 'other' : (CHANNEL_KINDS.get(channel.type) ?? 'other');

export const trackCommandInvoked = (
  userId: string,
  props: ChatEventProps,
): void => {
  const { client } = state;

  if (client === null) {
    return;
  }

  client.capture({
    distinctId: hashUserId(userId),
    event: 'command_invoked',
    options: PERSONLESS,
    properties: {
      channel_kind: channelKind(props),
      command: props.command,
      guild_id: props.guildId,
      service: SERVICE,
      surface: props.surface,
      ...getRevisionProperties(),
    },
  });
};

export const trackMessageAnswered = (
  userId: string,
  props: ChatEventProps & { responseId: null | string },
): void => {
  const { client } = state;

  if (client === null) {
    return;
  }

  client.capture({
    distinctId: hashUserId(userId),
    event: 'message_answered',
    options: PERSONLESS,
    properties: {
      channel_kind: channelKind(props),
      command: props.command,
      guild_id: props.guildId,
      response_id: props.responseId,
      service: SERVICE,
      surface: props.surface,
      ...getRevisionProperties(),
    },
  });
};

type InteractionEventProps = {
  command: string;
  durationMs: number;
  errorType?: string | undefined;
  item?: string | undefined;
  module?: string | undefined;
  outcome: InteractionOutcome;
  surface: 'dm' | 'guild';
  type: 'autocomplete' | 'button' | 'chat' | 'context' | 'modal';
};

export const trackInteraction = (
  userId: string,
  props: InteractionEventProps,
): void => {
  const { client } = state;

  // Autocomplete fires on every keystroke and carries no query, so only its
  // failures are worth an event.
  if (
    client === null ||
    (props.type === 'autocomplete' && props.outcome === 'ok')
  ) {
    return;
  }

  client.capture({
    distinctId: hashUserId(userId),
    event: 'interaction',
    options: PERSONLESS,
    properties: {
      command: props.command,
      duration_ms: props.durationMs,
      ...(props.errorType !== undefined && { error_type: props.errorType }),
      ...(props.item !== undefined && { item: props.item }),
      ...(props.module !== undefined && { module: props.module }),
      outcome: props.outcome,
      service: SERVICE,
      surface: props.surface,
      type: props.type,
      ...getRevisionProperties(),
    },
  });
};

// Whether a card's extra data came back: the course card's channel and
// "prerequisite for" lists (Directus), the staff card's consultations
// (FINKI Hub's MCP server). `empty` is an answer with nothing to show.
type CardDetailsEventProps = {
  card: 'course' | 'staff';
  durationMs: number;
  outcome: 'empty' | 'ok' | 'unavailable';
  source: 'directus' | 'mcp';
};

// The outcome of a card's extra data: null when it did not come back, else
// whether it had anything to show.
export const cardDetailsOutcome = (
  shown: boolean | null,
): CardDetailsEventProps['outcome'] => {
  if (shown === null) {
    return 'unavailable';
  }

  return shown ? 'ok' : 'empty';
};

export const trackCardDetails = (
  userId: string,
  props: CardDetailsEventProps,
): void => {
  const { client } = state;

  if (client === null) {
    return;
  }

  client.capture({
    distinctId: hashUserId(userId),
    event: 'card_details',
    options: PERSONLESS,
    properties: {
      card: props.card,
      duration_ms: props.durationMs,
      outcome: props.outcome,
      service: SERVICE,
      source: props.source,
      ...getRevisionProperties(),
    },
  });
};

// A data set that could not be reloaded, so an older copy or none is in use.
export const trackDataReloadFailed = (
  dataset: string,
  stage: 'fetch' | 'parse',
): void => {
  const { client } = state;

  if (client === null) {
    return;
  }

  client.capture({
    distinctId: FALLBACK_DISTINCT_ID,
    event: 'data_reload_failed',
    options: PERSONLESS,
    properties: {
      dataset,
      service: SERVICE,
      stage,
      ...getRevisionProperties(),
    },
  });
};

type LifecycleEventProps = {
  guildCount?: number;
  guildId?: string;
  memberCount?: number;
};

export const trackLifecycle = (
  event: string,
  props: LifecycleEventProps = {},
): void => {
  const { client } = state;

  if (client === null) {
    return;
  }

  client.capture({
    distinctId: FALLBACK_DISTINCT_ID,
    event,
    options: PERSONLESS,
    properties: {
      ...(props.guildCount !== undefined && { guild_count: props.guildCount }),
      ...(props.guildId !== undefined && { guild_id: props.guildId }),
      ...(props.memberCount !== undefined && {
        member_count: props.memberCount,
      }),
      service: SERVICE,
      ...getRevisionProperties(),
    },
  });
};

type ExceptionProps = {
  command?: string;
  phase?: string;
  surface?: string;
};

// Exact labels from the two streaming callers and conversation continuation.
const EXCEPTION_COMMANDS = new Set([
  'chat conversation continuation',
  'chat query command',
  'Prompt context command',
]);
const EXCEPTION_SURFACES = new Set(['interaction', 'reply', 'thread']);
const EXCEPTION_PHASES = new Set([
  'background_task',
  'event_handler',
  'uncaught_exception',
  'unhandled_rejection',
]);

const allowedLabel = (value: string, allowed: Set<string>) =>
  allowed.has(value) ? value : 'unknown';

export const captureException = (
  error: unknown,
  userId: null | string,
  props: ExceptionProps = {},
): void => {
  const { client } = state;

  if (client === null) {
    return;
  }

  try {
    const distinctId =
      userId === null ? FALLBACK_DISTINCT_ID : hashUserId(userId);
    const category = errorCategory(error);
    const capturedError = sanitizeExceptionForCapture(category);
    const command =
      props.command === undefined
        ? undefined
        : allowedLabel(props.command, EXCEPTION_COMMANDS);
    const phase =
      props.phase === undefined
        ? undefined
        : allowedLabel(props.phase, EXCEPTION_PHASES);
    client.captureException(capturedError, {
      distinctId,
      options: PERSONLESS,
      properties: {
        // Group issues by where they failed, not only by the redacted message.
        $exception_fingerprint: `${phase ?? 'none'}:${command ?? 'none'}:${category}`,
        ...(command !== undefined && { command }),
        error_type: category,
        ...(phase !== undefined && { phase }),
        service: SERVICE,
        ...(props.surface !== undefined && {
          surface: allowedLabel(props.surface, EXCEPTION_SURFACES),
        }),
        ...getRevisionProperties(),
      },
    });
  } catch {
    logger.debug('Failed capturing exception in PostHog');
  }
};
