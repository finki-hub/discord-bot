import {
  type ChatInputCommandInteraction,
  codeBlock,
  type Message,
  type MessageContextMenuCommandInteraction,
  MessageFlags,
  type UserContextMenuCommandInteraction,
} from 'discord.js';

import type { StreamEvent } from '@/common/types/StreamEvent.js';

import { translateStep } from '@/translations/dictionaries.js';
import { labels, toolStatusLabels } from '@/translations/labels.js';

type EventProducer = (
  emit: (event: StreamEvent) => Promise<void>,
) => Promise<void>;

type StreamableInteraction =
  | ChatInputCommandInteraction
  | MessageContextMenuCommandInteraction
  | UserContextMenuCommandInteraction;

// Answers often end with a link, and its preview card would dwarf the answer.
const NO_EMBEDS = { flags: MessageFlags.SuppressEmbeds } as const;

const EPHEMERAL_NO_EMBEDS_FLAGS =
  // eslint-disable-next-line no-bitwise -- combining distinct message flag bits
  MessageFlags.SuppressEmbeds | MessageFlags.Ephemeral;

// Answers and knowledge-base content are untrusted text: `@everyone` or a role
// mention in them must never ping. Only IDs passed in explicitly are allowed.
// Exported so every later edit of streamed content can carry the same policy.
export const allowedMentions = (mentionUserIds: readonly string[] = []) => ({
  allowedMentions: {
    parse: [],
    repliedUser: false,
    ...(mentionUserIds.length > 0 && { users: [...mentionUserIds] }),
  },
});

type StreamReplyOptions = {
  language?: string;
  mentionUserIds?: readonly string[];
  useCodeBlock?: boolean;
};

export const safeEphemeralReplyToInteraction = async (
  interaction: StreamableInteraction,
  content: string,
): Promise<void> => {
  if (interaction.deferred) {
    if (interaction.ephemeral === true) {
      await interaction.editReply({ content });
      return;
    }

    await interaction.deleteReply();
    await interaction.followUp({ content, flags: MessageFlags.Ephemeral });
    return;
  }

  if (interaction.replied) {
    await interaction.followUp({ content, flags: MessageFlags.Ephemeral });
    return;
  }

  await interaction.reply({ content, flags: MessageFlags.Ephemeral });
};

const splitMessage = function* (message: string) {
  if (message === '') {
    yield '';

    return;
  }

  const delimiters = ['\n'];
  const length = 1_999;

  const findSplitIndex = (text: string) => {
    for (const char of delimiters) {
      const delimiterIndex = text.slice(0, length).lastIndexOf(char) + 1;

      if (delimiterIndex) {
        return delimiterIndex;
      }
    }

    return length;
  };

  let output;
  let currentMessage = message;

  while (currentMessage) {
    if (currentMessage.length > length) {
      const index = findSplitIndex(currentMessage);

      output = currentMessage.slice(0, Math.max(0, index));
      currentMessage = currentMessage.slice(index);
    } else {
      output = currentMessage;
      currentMessage = '';
    }

    yield output;
  }
};

export const safeReplyToInteraction = async (
  interaction:
    | ChatInputCommandInteraction
    | MessageContextMenuCommandInteraction
    | UserContextMenuCommandInteraction,
  message: string,
  options: {
    ephemeral?: boolean;
    language?: string;
    mentionUserIds?: readonly string[];
    useCodeBlock?: boolean;
  } = {},
) => {
  const {
    ephemeral = false,
    language = '',
    mentionUserIds = [],
    useCodeBlock = false,
  } = options;
  const mentionOptions = allowedMentions(mentionUserIds);
  const ephemeralOptions = ephemeral
    ? ({ flags: MessageFlags.Ephemeral } as const)
    : {};
  let reply = false;

  for (const output of splitMessage(message)) {
    const nextOutput = output.length === 0 ? labels.none : output;
    const nextReply = useCodeBlock
      ? codeBlock(language, nextOutput)
      : nextOutput;

    if (reply) {
      await interaction.followUp({
        ...mentionOptions,
        ...ephemeralOptions,
        content: nextReply,
      });
    } else if (interaction.deferred) {
      await interaction.editReply({
        ...mentionOptions,
        content: nextReply,
      });
    } else {
      await interaction.reply({
        ...mentionOptions,
        ...ephemeralOptions,
        content: nextReply,
      });
    }

    reply = true;
  }
};

const smartSplit = (text: string, maxLength: number): [string, string] => {
  if (text.length <= maxLength) return [text, ''];

  let splitIdx = text.lastIndexOf('\n', maxLength);
  if (splitIdx === -1) {
    splitIdx = text.lastIndexOf(' ', maxLength);
  }

  if (splitIdx === -1) {
    splitIdx = maxLength;
    return [text.slice(0, splitIdx), text.slice(splitIdx)];
  }

  return text[splitIdx] === '\n'
    ? [text.slice(0, splitIdx + 1), text.slice(splitIdx + 1)]
    : [text.slice(0, splitIdx), text.slice(splitIdx + 1)];
};

const MAX_STREAM_LENGTH = 2_000;

type StreamBlock =
  { step: ToolStep; type: 'tool' } | { text: string; type: 'text' };

type StreamView = {
  blocks: StreamBlock[];
  finished: boolean;
  // Text hidden by a pre-tool `status`: restored once a `tool_call` shows the API
  // keeps text across tool calls, discarded by a legacy `reset`.
  hidden: StreamBlock[];
  reasoning: string;
  status: null | string;
  toolMode: boolean;
};

type ToolStep = {
  id: string;
  label: string;
  name: string;
  state: 'done' | 'failed' | 'running';
  summary: string;
};

const SEARCH_TOOL = 'search_knowledge_base';
const TOOL_LINE_LABEL_WIDTH = 160;
const TOOL_STEP_MARKERS = { done: '✅', failed: '⚠️', running: '⏳' } as const;

const textOf = (blocks: StreamBlock[]): string =>
  blocks.map((block) => (block.type === 'text' ? block.text : '')).join('');

const toSubtext = (text: string): string => {
  const line = text.replaceAll(/\s+/gu, ' ').trim();
  return line.length > TOOL_LINE_LABEL_WIDTH
    ? `${line.slice(0, TOOL_LINE_LABEL_WIDTH - 1)}…`
    : line;
};

const formatToolStep = (step: ToolStep): string => {
  const icon = step.name === SEARCH_TOOL ? '🔎' : '🛠️';
  const marker = TOOL_STEP_MARKERS[step.state];
  const summary = step.summary === '' ? '' : ` ${toSubtext(step.summary)}`;
  return `-# ${icon} ${toSubtext(step.label)} · ${marker}${summary}`;
};

// Several calls of one tool in a row with the same label (data queries, say)
// read as one line with a count; any still running or failed shows on it.
const formatToolRun = (steps: ToolStep[]): string => {
  const [first] = steps;
  if (first === undefined) {
    return '';
  }
  if (steps.length === 1) {
    return formatToolStep(first);
  }
  const failed = steps.find((step) => step.state === 'failed');
  let state: ToolStep['state'] = 'done';
  if (steps.some((step) => step.state === 'running')) {
    state = 'running';
  } else if (failed !== undefined) {
    state = 'failed';
  }
  const icon = first.name === SEARCH_TOOL ? '🔎' : '🛠️';
  const reason =
    state === 'failed' && failed !== undefined && failed.summary !== ''
      ? ` ${toSubtext(failed.summary)}`
      : '';
  return `-# ${icon} ${toSubtext(first.label)} ×${steps.length} · ${TOOL_STEP_MARKERS[state]}${reason}`;
};

const sameRun = (step: ToolStep, run: ToolStep[]): boolean => {
  const last = run.at(-1);
  return last?.name === step.name && last.label === step.label;
};

// Wrap a single logical line to `width`, breaking on a space where possible so a
// blockquote line never exceeds the message split window (see formatReasoning).
const wrapLine = (line: string, width: number): string[] => {
  if (line.length <= width) {
    return [line];
  }

  const wrapped: string[] = [];
  let rest = line;
  while (rest.length > width) {
    const space = rest.lastIndexOf(' ', width);
    const cut = space > 0 ? space : width;
    wrapped.push(rest.slice(0, cut));
    rest = rest.slice(space > 0 ? cut + 1 : cut);
  }
  wrapped.push(rest);

  return wrapped;
};

// Leave room for the longest line prefix ("> 🧠 ", 5 UTF-16 units) so a prefixed
// reasoning line stays within MAX_STREAM_LENGTH.
const REASONING_LINE_WIDTH = MAX_STREAM_LENGTH - 6;

// Reasoning streams on a separate channel and renders as a blockquote above the
// answer, so it reads as the model's thinking rather than part of the answer.
// Trimmed so a trailing/leading newline does not emit a stray empty `> ` line,
// and long lines are pre-wrapped so the blockquote prefix survives message
// splitting (a split then always lands on a newline between `> ` lines).
const formatReasoning = (reasoning: string): string =>
  reasoning
    .trim()
    .split('\n')
    .flatMap((line) => wrapLine(line, REASONING_LINE_WIDTH))
    .map((line, index) => (index === 0 ? `> 🧠 ${line}` : `> ${line}`))
    .join('\n');

const blockText = (block: StreamBlock): string =>
  block.type === 'text' ? block.text.trim() : '';

// While streaming, tool steps sit inline between the text written around them;
// the finished answer keeps only the text.
const composeToolBody = (view: StreamView): string => {
  if (view.finished) {
    return view.blocks
      .map(blockText)
      .filter((text) => text !== '')
      .join('\n\n');
  }

  const lines: string[] = [];
  let run: ToolStep[] = [];
  for (const block of view.blocks) {
    if (
      block.type === 'tool' &&
      (run.length === 0 || sameRun(block.step, run))
    ) {
      run.push(block.step);
      continue;
    }
    if (run.length > 0) {
      lines.push(formatToolRun(run));
    }
    if (block.type === 'tool') {
      run = [block.step];
    } else {
      run = [];
      lines.push(blockText(block));
    }
  }
  if (run.length > 0) {
    lines.push(formatToolRun(run));
  }
  const shown = lines.filter((line) => line !== '');
  if (view.status !== null) {
    shown.push(`-# ${toSubtext(view.status)}`);
  }
  return shown.join('\n');
};

const composeLegacyBody = (view: StreamView): string => {
  const answer = textOf(view.blocks);
  // Before answer tokens arrive the lower region shows the status (or nothing);
  // once they stream, the answer takes over that region below the reasoning.
  return answer === '' ? (view.status ?? '') : answer;
};

export const composeStreamView = (view: StreamView): string => {
  const head =
    view.reasoning.trim() === '' ? '' : formatReasoning(view.reasoning);
  const tail = view.toolMode ? composeToolBody(view) : composeLegacyBody(view);

  return [head, tail].filter((part) => part !== '').join('\n\n');
};

// `heading` is a line kept at the top of the first message.
export const splitStreamMessage = (text: string, heading = ''): string[] => {
  const top = heading === '' ? '' : `${heading}\n`;
  const messages: string[] = [];
  let rest = text;
  let limit = MAX_STREAM_LENGTH - top.length;

  while (rest.length > limit) {
    const [head, tail] = smartSplit(rest, limit);
    messages.push(head);
    rest = tail;
    limit = MAX_STREAM_LENGTH;
  }

  messages.push(rest);

  return messages.map((message, index) =>
    index === 0 ? `${top}${message}` : message,
  );
};

const appendText = (view: StreamView, text: string) => {
  const last = view.blocks.at(-1);
  if (last?.type === 'text') {
    last.text += text;
    return;
  }
  view.blocks.push({ text, type: 'text' });
};

const findToolStep = (view: StreamView, id: string): ToolStep | undefined => {
  for (const block of view.blocks) {
    if (block.type === 'tool' && block.step.id === id) {
      return block.step;
    }
  }
  return undefined;
};

// `soon` batches bursts of parallel tool calls and their results into one edit.
type FlushMode = 'none' | 'now' | 'soon' | 'throttled';

const applyStatus = (
  view: StreamView,
  event: Extract<StreamEvent, { type: 'status' }>,
): FlushMode => {
  if (view.toolMode) {
    // Tool statuses duplicate the tool_call steps already shown.
    if (event.tool) {
      return 'none';
    }
    view.status = translateStep(event.label);
    return 'now';
  }

  const override = event.tool ? toolStatusLabels.get(event.tool) : undefined;
  view.hidden.push(...view.blocks);
  view.blocks = [];
  view.status = translateStep(override ?? event.label);
  return 'now';
};

const applyToolCall = (
  view: StreamView,
  event: Extract<StreamEvent, { type: 'tool_call' }>,
): FlushMode => {
  if (!view.toolMode) {
    view.toolMode = true;
    view.blocks = [...view.hidden, ...view.blocks];
    view.hidden = [];
  }
  view.status = null;
  if (findToolStep(view, event.id) !== undefined) {
    return 'none';
  }
  view.blocks.push({
    step: {
      id: event.id,
      label: translateStep(event.label),
      name: event.name,
      state: 'running',
      summary: '',
    },
    type: 'tool',
  });
  return 'soon';
};

const applyViewEvent = (view: StreamView, event: StreamEvent): FlushMode => {
  switch (event.type) {
    case 'done':
      return 'none';
    case 'error': {
      view.status = null;
      const last = view.blocks.at(-1);
      if (textOf(view.blocks) !== '' && last?.type === 'text') {
        last.text += `\n\n${event.message}`;
      } else {
        view.blocks.push({ text: event.message, type: 'text' });
      }
      return 'now';
    }
    case 'reset':
      // Drop any pre-tool answer preamble so only the real answer remains;
      // accumulated reasoning and tool steps are preserved.
      view.blocks = view.blocks.filter((block) => block.type === 'tool');
      view.hidden = [];
      view.status = null;
      return 'none';
    case 'status':
      return applyStatus(view, event);
    case 'thinking':
      view.status = null;
      view.reasoning += event.text;
      return 'throttled';
    case 'token':
      view.status = null;
      appendText(view, event.text);
      return 'throttled';
    case 'tool_call':
      return applyToolCall(view, event);
    case 'tool_result':
      break;
    case 'widget':
      // Drawn as cards once the answer is complete.
      return 'none';
  }

  // Results arrive in any order; match them to their call by id.
  const step = findToolStep(view, event.id);
  if (step === undefined) {
    return 'none';
  }
  step.state = event.ok ? 'done' : 'failed';
  step.summary = translateStep(event.summary);
  return 'soon';
};

const runStreaming = async (
  produce: EventProducer,
  flush: (index: number, content: string) => Promise<void>,
  prune?: (keepCount: number) => Promise<void>,
  heading?: string,
) => {
  const view: StreamView = {
    blocks: [],
    finished: false,
    hidden: [],
    reasoning: '',
    status: null,
    toolMode: false,
  };
  let lastEdit = Date.now();
  let editing: null | Promise<void> = null;
  let trailing: ReturnType<typeof setTimeout> | undefined;

  const flushAll = async () => {
    const buffers = splitStreamMessage(composeStreamView(view), heading);
    for (const [index, buffer] of buffers.entries()) {
      await flush(index, buffer);
    }
    // Drop messages left over from a previously longer view (e.g. a pre-tool
    // preamble cleared by `reset`) so stale content does not linger in the channel.
    await prune?.(buffers.length);
  };

  // Drops the waiting edit and lets the running one finish.
  const settle = async () => {
    clearTimeout(trailing);
    trailing = undefined;
    // eslint-disable-next-line no-unmodified-loop-condition -- the awaited edit resets it
    while (editing !== null) {
      try {
        await editing;
      } catch {
        // The edit that failed reported its own error.
      }
    }
  };

  // Edits run one at a time, in order, whether an event or the trailing timer
  // triggers them.
  const edit = async () => {
    await settle();
    lastEdit = Date.now();
    editing = flushAll();
    try {
      await editing;
    } finally {
      // eslint-disable-next-line require-atomic-updates -- only this edit owns `editing` until it finishes
      editing = null;
    }
  };

  const editQuietly = async () => {
    try {
      await edit();
    } catch {
      // A timer edit has no caller to report to; the final edit retries.
    }
  };

  const handleEvent = async (event: StreamEvent) => {
    const mode = applyViewEvent(view, event);
    if (mode === 'none') {
      return;
    }
    const window = { now: 0, soon: 300, throttled: 1_000 }[mode];
    const wait = window - (Date.now() - lastEdit);
    if (mode === 'now' || wait < 0) {
      await edit();
      return;
    }
    // A skipped edit must still land if no later event arrives, or a tool step
    // could stay invisible for the whole search.
    trailing ??= setTimeout(() => {
      void editQuietly();
    }, wait);
  };

  try {
    await produce(handleEvent);
  } catch (error) {
    // The caller reports the error, maybe in the same message: no progress edit
    // may land after it.
    await settle();
    throw error;
  }

  view.finished = true;
  await edit();
};

// Delete tracked messages beyond `keepCount` when a streamed view shrinks to
// fewer messages than were already sent. Truncates the caller's array first so
// later flushes recreate from a clean state; deletion is best-effort.
const pruneSurplusMessages = async (
  sentMessages: Message[],
  keepCount: number,
  deleteMessage: (message: Message) => Promise<unknown> = (message) =>
    message.delete(),
): Promise<void> => {
  const surplus = sentMessages.slice(keepCount);
  if (surplus.length === 0) {
    return;
  }

  sentMessages.length = keepCount;
  for (const surplusMessage of surplus) {
    try {
      await deleteMessage(surplusMessage);
    } catch {
      // Best-effort: the follow-up may already be gone.
    }
  }
};

export const safeStreamReplyToInteraction = async (
  interaction: StreamableInteraction,
  produce: EventProducer,
  options: StreamReplyOptions = {},
): Promise<Message[]> => {
  const { language = '', mentionUserIds = [], useCodeBlock = false } = options;

  const baseOptions = {
    ...NO_EMBEDS,
    ...allowedMentions(mentionUserIds),
  };
  const ephemeral = interaction.ephemeral === true;
  const replyOptions = ephemeral
    ? { ...baseOptions, flags: EPHEMERAL_NO_EMBEDS_FLAGS }
    : baseOptions;
  const formatContent = (text: string) =>
    useCodeBlock ? codeBlock(language, text) : text;

  const sentMessages: Message[] = [];

  // Assignments go through these synchronous setters so the streaming awaits in
  // `flush` do not trip the require-atomic-updates rule.
  const rememberReply = (sent: Message) => {
    sentMessages[0] = sent;
  };
  const rememberFollowUp = (index: number, sent: Message) => {
    sentMessages[index] = sent;
  };

  const flush = async (index: number, content: string) => {
    if (content.length === 0) {
      return;
    }

    if (index === 0) {
      if (sentMessages[0] === undefined) {
        const sendReply = async () => {
          if (interaction.deferred || interaction.replied) {
            return interaction.editReply({
              ...baseOptions,
              content: formatContent(content),
            });
          }

          await interaction.reply({
            ...replyOptions,
            content: formatContent(content),
          });

          return interaction.fetchReply();
        };

        const first = await sendReply();
        rememberReply(first);
      } else {
        // Keep the stored message's content current: ephemeral replies cannot
        // be fetched again, and the footnote relies on this object.
        const edited = await interaction.editReply({
          ...baseOptions,
          content: formatContent(content),
        });
        rememberReply(edited);
      }

      return;
    }

    const existing = sentMessages[index];
    if (existing !== undefined) {
      if (ephemeral) {
        // Ephemeral follow-ups live on the interaction webhook, not in the
        // channel, so they must be edited through it.
        const edited = await interaction.webhook.editMessage(existing, {
          ...baseOptions,
          content: formatContent(content),
        });
        rememberFollowUp(index, edited);
      } else {
        // A plain edit re-parses mentions with default allowances unless the
        // policy travels with it.
        await existing.edit({
          ...baseOptions,
          content: formatContent(content),
        });
      }

      return;
    }

    const sent = await interaction.followUp({
      ...replyOptions,
      content: formatContent(content),
    });
    rememberFollowUp(index, sent);
  };

  await runStreaming(produce, flush, (keepCount) =>
    pruneSurplusMessages(
      sentMessages,
      keepCount,
      ephemeral
        ? (message) => interaction.webhook.deleteMessage(message)
        : undefined,
    ),
  );

  return sentMessages;
};

export const safeStreamReplyToMessage = async (
  message: Message,
  produce: EventProducer,
  options: StreamReplyOptions & {
    // Writes in the message itself, under this line, instead of replying to it.
    heading?: string | undefined;
  } = {},
): Promise<Message[]> => {
  const {
    heading,
    language = '',
    mentionUserIds = [],
    useCodeBlock = false,
  } = options;

  const baseOptions = {
    ...NO_EMBEDS,
    ...allowedMentions(mentionUserIds),
  };
  const formatContent = (text: string) =>
    useCodeBlock ? codeBlock(language, text) : text;

  const sentMessages: Message[] = heading === undefined ? [] : [message];

  const remember = (index: number, sent: Message) => {
    sentMessages[index] = sent;
  };

  const flush = async (index: number, content: string) => {
    if (content.length === 0) {
      return;
    }

    const existing = sentMessages[index];
    if (existing !== undefined) {
      // A plain edit re-parses mentions with default allowances unless the
      // policy travels with it.
      await existing.edit({ ...baseOptions, content: formatContent(content) });

      return;
    }

    const sent = await message.reply({
      ...baseOptions,
      content: formatContent(content),
    });
    remember(index, sent);
  };

  await runStreaming(
    produce,
    flush,
    (keepCount) => pruneSurplusMessages(sentMessages, keepCount),
    heading,
  );

  return sentMessages;
};
