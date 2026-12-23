import {
  type ButtonInteraction,
  type ChatInputCommandInteraction,
  MessageFlags,
} from 'discord.js';

export type InteractionCall = {
  readonly kind: InteractionCallKind;
  readonly payload: unknown;
};
export type InteractionCallKind =
  'defer' | 'delete' | 'edit' | 'followUp' | 'reply' | 'update';
export type InteractionState = {
  deferred: boolean;
  ephemeral: boolean;
  replied: boolean;
  readonly calls: InteractionCall[];
  readonly requestOrder: string[];
};

export const fakeInteraction = (
  commandName: string,
  subcommand: string,
  userId: string,
): {
  readonly interaction: ChatInputCommandInteraction;
  readonly state: InteractionState;
} => {
  const state: InteractionState = {
    calls: [],
    deferred: false,
    ephemeral: false,
    replied: false,
    requestOrder: [],
  };
  const interaction = {
    commandName,
    guild: null,
    guildId: null,
    get deferred() {
      return state.deferred;
    },
    get ephemeral() {
      return state.ephemeral;
    },
    get replied() {
      return state.replied;
    },
    options: {
      getSubcommand: () => subcommand,
    },
    user: {
      avatarURL: () => null,
      displayName: 'Privacy Test',
      id: userId,
      tag: 'Privacy Test',
    },
    deferReply: (payload: unknown) => {
      state.deferred = true;
      state.ephemeral =
        typeof payload === 'object' &&
        payload !== null &&
        'flags' in payload &&
        payload.flags === MessageFlags.Ephemeral;
      state.calls.push({ kind: 'defer', payload });
      state.requestOrder.push('defer');
      return Promise.resolve();
    },
    deleteReply: () => {
      state.calls.push({ kind: 'delete', payload: undefined });
      return Promise.resolve();
    },
    editReply: (payload: unknown) => {
      state.calls.push({ kind: 'edit', payload });
      return Promise.resolve({ id: 'edit-response' });
    },
    followUp: (payload: unknown) => {
      state.calls.push({ kind: 'followUp', payload });
      return Promise.resolve({ id: `follow-up-${state.calls.length}` });
    },
    reply: (payload: unknown) => {
      state.replied = true;
      state.calls.push({ kind: 'reply', payload });
      return Promise.resolve({ id: 'reply-response' });
    },
    fetchReply: () => Promise.resolve({ id: 'reply-response' }),
  } as unknown as ChatInputCommandInteraction;

  return { interaction, state };
};

export const fakeButton = (customId: string, userId: string) => {
  const { interaction, state } = fakeInteraction(customId, '', userId);
  Object.assign(interaction, {
    update: (payload: unknown) => {
      state.replied = true;
      state.calls.push({ kind: 'update', payload });
      return Promise.resolve();
    },
  });

  return { interaction: interaction as unknown as ButtonInteraction, state };
};

export const callsOf = (
  state: InteractionState,
  kind: InteractionCallKind,
): readonly InteractionCall[] =>
  state.calls.filter((call) => call.kind === kind);

export const jsonResponse = (body: unknown): Response => Response.json(body);

export const payloadFlags = (payload: unknown): unknown =>
  typeof payload !== 'object' || payload === null || !('flags' in payload)
    ? undefined
    : payload.flags;

export const requestUrl = (input: Parameters<typeof fetch>[0]): URL => {
  if (typeof input === 'string') {
    return new URL(input);
  }
  return input instanceof URL ? input : new URL(input.url);
};
