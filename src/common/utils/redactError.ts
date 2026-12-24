import type { EventMessage } from 'posthog-node';

// A class name, with the numeric code of a `DiscordAPIError[50001]`.
const errorNamePattern = /^[$A-Z_a-z][\w$]{0,63}(?:\[\d{1,8}\])?$/u;
// The part of a stack header before the message, as in `TypeError: ` or Node's
// `TypeError [ERR_CODE]: `.
const headerPattern = /^[^\s:]+(?: \[\w+\])?: $/u;
const emptyHeaderPattern = /^[^\s:]+(?: \[\w+\])?$/u;
const functionPattern = /^[\w$.<>[\] #]{1,128}$/u;
// A V8 frame: `at fn (file:line:col)`, `at file:line:col`, or a frame without a
// position such as `at Array.map (<anonymous>)` or
// `at async Promise.all (index 0)`.
const callFramePattern =
  /^\s+at .+ \((?:.+:\d+:\d+|<anonymous>|native|index \d+)\)$/u;
const positionPattern = /:\d+:\d+\)?$/u;
const locationFramePattern = /^\s+at .+:\d+:\d+$/u;
const isStackFrame = (line: string): boolean =>
  callFramePattern.test(line) || locationFramePattern.test(line);

const withoutQuery = (line: string): string => {
  const query = line.indexOf('?');
  const position = positionPattern.exec(line)?.[0];

  return query === -1 || position === undefined
    ? line
    : line.slice(0, query) + position;
};

// The stack frame lines below the `Name: message` header, or none unless the
// header matches the current message and every other line is a V8 frame, so
// message text never leaks.
const stackFrames = ({ message, stack }: Error): string[] => {
  if (typeof stack !== 'string' || typeof message !== 'string') {
    return [];
  }

  const lines = stack.split('\n');
  const headerLength = message.split('\n').length;
  const header = lines.slice(0, headerLength).join('\n');
  // V8 keeps the header it wrote first, also if the message changes later.
  const className = header.slice(0, header.length - message.length);
  if (
    !header.endsWith(message) ||
    !(message === '' ? emptyHeaderPattern : headerPattern).test(className)
  ) {
    return [];
  }

  const frames = lines.slice(headerLength);

  // The SDK strips `file://`, which would make the host of a network path look
  // like a relative directory, so such a path is made absolute first. It also
  // resolves `..`, so a query string goes before it could become a path.
  return frames.every((line) => isStackFrame(line))
    ? frames.map((line) =>
        withoutQuery(line).replaceAll(/file:\/\/(?=[^/])/giu, 'file:////'),
      )
    : [];
};

// Keeps the error class and the stack frames but replaces the message with the
// category. The header is always present, so the SDK never synthesizes a
// capture-site stack for a missing or empty one.
export const redactError = (error: unknown, category: string): Error => {
  let name = 'Error';
  let frames: string[] = [];
  try {
    if (Error.isError(error)) {
      frames = stackFrames(error);
      const errorName: unknown = error.name;
      if (typeof errorName === 'string' && errorNamePattern.test(errorName)) {
        name = errorName;
      }
    }
  } catch {
    name = 'Error';
    frames = [];
  }

  const safeError = new Error(category);
  // eslint-disable-next-line unicorn/no-error-property-assignment -- Report the original class name.
  safeError.name = name;
  // eslint-disable-next-line unicorn/no-error-property-assignment -- Replace the message header but keep the frames.
  safeError.stack = [`${name}: ${category}`, ...frames].join('\n');

  return safeError;
};

const nodeModules = 'node_modules/';
const internalPattern = /^(?:<anonymous>|node:[\w/]+)$/u;
const inlinePattern = /eval at |data:/iu;
const queryPattern = /[#?]/u;
const scriptPathPattern =
  /^(?:(?!\.{1,2}\/)[\w@.+-]+\/)*[\w@.+-]+\.[cm]?[jt]sx?$/u;

// The SDK makes paths relative to the working directory. A path outside it can
// name a host or a user, so only its part from node_modules or its file name
// is kept. Inline source, eval locations and query strings are never kept.
const safeFilename = (value: string): string | undefined => {
  if (internalPattern.test(value)) {
    return value;
  }
  if (inlinePattern.test(value)) {
    return undefined;
  }

  const [location = ''] = value.split(queryPattern);
  const path = location.replaceAll('\\', '/');
  const start = `/${path}`.lastIndexOf(`/${nodeModules}`);

  return [
    start === -1 ? path : path.slice(start),
    path.slice(path.lastIndexOf('/') + 1),
  ].find((candidate) => scriptPathPattern.test(candidate));
};

const field = (value: unknown, key: string): unknown =>
  typeof value === 'object' && value !== null
    ? (value as Readonly<Record<string, unknown>>)[key]
    : undefined;

// Rebuilds a frame from its location only: the SDK also reads the source files
// and adds the lines around each frame, which are not sent.
const safeFrame = (frame: unknown): Record<string, unknown> => {
  const filename = field(frame, 'filename');
  const name = field(frame, 'function');

  return {
    colno: field(frame, 'colno'),
    filename: typeof filename === 'string' ? safeFilename(filename) : undefined,
    function:
      typeof name === 'string' && functionPattern.test(name) ? name : '?',
    // eslint-disable-next-line camelcase -- PostHog frame fields use snake_case.
    in_app: field(frame, 'in_app') === true,
    lineno: field(frame, 'lineno'),
    platform: field(frame, 'platform'),
  };
};

const safeException = (exception: unknown): unknown => {
  const frames = field(field(exception, 'stacktrace'), 'frames');

  return Array.isArray(frames)
    ? {
        ...(exception as Record<string, unknown>),
        stacktrace: { frames: frames.map(safeFrame), type: 'raw' },
      }
    : exception;
};

// The PostHog client's `beforeSend`: reduces the frames of an $exception.
export const redactFrames = (event: EventMessage): EventMessage => {
  const exceptions: unknown = event.properties?.['$exception_list'];
  if (event.event !== '$exception' || !Array.isArray(exceptions)) {
    return event;
  }

  return {
    ...event,
    properties: {
      ...event.properties,
      // eslint-disable-next-line camelcase -- PostHog exception list property is snake_case.
      $exception_list: exceptions.map(safeException),
    },
  };
};
