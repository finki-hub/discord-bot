import type { EventMessage } from 'posthog-node';

const errorNamePattern = /^[$A-Z_a-z][\w$]{0,63}$/u;
const functionPattern = /^[\w$.<>[\] #]{1,128}$/u;
// A V8 frame: `at fn (file:line:col)`, `at file:line:col`, or a frame without a
// position such as `at Array.map (<anonymous>)`.
const callFramePattern = /^\s+at .+ \((?:.+:\d+:\d+|<anonymous>|native)\)$/u;
const locationFramePattern = /^\s+at .+:\d+:\d+$/u;
const isStackFrame = (line: string): boolean =>
  callFramePattern.test(line) || locationFramePattern.test(line);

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
  if (message !== '' && !header.endsWith(`: ${message}`)) {
    return [];
  }

  const frames = lines.slice(headerLength);

  return frames.every((line) => isStackFrame(line)) ? frames : [];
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
      if (errorNamePattern.test(error.name)) {
        name = error.name;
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

// The SDK makes paths relative to the working directory. A path outside it can
// name a host or a user, so only its part from node_modules or its file name
// is kept.
const safeFilename = (value: string): string => {
  const path = value.replaceAll('\\', '/');
  const start = path.lastIndexOf(nodeModules);
  if (start !== -1) {
    return path.slice(start);
  }

  return path.startsWith('/') || path.startsWith('..') || path.includes(':/')
    ? path.slice(path.lastIndexOf('/') + 1)
    : path;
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
