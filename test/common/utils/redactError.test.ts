import { expect, test, vi } from 'vitest';

import { redactError, redactFrames } from '@/common/utils/redactError.js';

const withStack = (stack: string, message = 'private'): Error =>
  Object.defineProperty(new Error(message), 'stack', { value: stack });

const redactedFrames = (error: unknown): string[] =>
  redactError(error, 'error').stack?.split('\n').slice(1) ?? [];

const redactedFrame = (frame: Record<string, unknown>): unknown => {
  const event = redactFrames({
    distinctId: 'id',
    event: '$exception',
    properties: {
      $exception_list: [{ stacktrace: { frames: [frame] } }],
    },
  });
  const [exception] = event.properties?.['$exception_list'] as Array<{
    stacktrace: { frames: unknown[] };
  }>;

  return exception?.stacktrace.frames[0];
};

test('keeps frames without a position, such as Promise.all', () => {
  const frames = [
    '    at async load (/app/dist/index.js:1:2)',
    '    at async Promise.all (index 0)',
    '    at Array.map (<anonymous>)',
    '    at async /app/dist/index.js:3:4',
  ];

  expect(
    redactedFrames(withStack(['Error: private', ...frames].join('\n'))),
  ).toStrictEqual(frames);
});

test('removes every line of a multi-line message', () => {
  const message = 'private\n    at secret (/home/alice/a.js:1:1)\nmore';
  const frame = '    at load (/app/dist/index.js:1:2)';

  expect(
    redactedFrames(withStack(`Error: ${message}\n${frame}`, message)),
  ).toStrictEqual([frame]);
});

test.each([
  ['a changed message', 'Error: original\n    at load (/app/a.js:1:2)'],
  [
    'a line that is not a frame',
    'Error: private\n    at load (/app/a.js:1:2)\nx',
  ],
])('drops the stack for %s', (_, stack) => {
  expect(redactedFrames(withStack(stack))).toStrictEqual([]);
});

test('makes the host of a file URL recognizable as an absolute path', () => {
  expect(
    redactedFrames(
      withStack('Error: private\n    at load (file://host/share/a.js:1:2)'),
    ),
  ).toStrictEqual(['    at load (file:////host/share/a.js:1:2)']);
});

test('reads the name once', () => {
  const error = withStack('Error: private');
  const name = vi
    .fn<() => string>()
    .mockReturnValueOnce('CustomError')
    .mockReturnValue('private name');
  Object.defineProperty(error, 'name', { get: name });

  expect(redactError(error, 'error').name).toBe('CustomError');
  expect(name).toHaveBeenCalledOnce();
});

test.each([
  ['TypeError', 'TypeError'],
  ['private name', 'Error'],
  [{ private: true }, 'Error'],
  ['DiscordAPIError[50001]', 'DiscordAPIError[50001]'],
  ['DiscordAPIError[private]', 'Error'],
])('reports the name %j as %s', (name, expected) => {
  const error = Object.defineProperty(new Error('private'), 'name', {
    value: name,
  });

  expect(redactError(error, 'error').name).toBe(expected);
});

test.each(['message', 'name', 'stack'])('survives a throwing %s', (key) => {
  const error = Object.defineProperty(new Error('private'), key, {
    get: () => {
      throw new Error('private');
    },
  });

  expect(redactError(error, 'error').stack).toBe('Error: error');
});

test.each(['private', null, undefined, { message: 'private' }])(
  'reports the non-error %j without its content',
  (value) => {
    expect(redactError(value, 'unknown').stack).toBe('Error: unknown');
  },
);

test.each([
  ['dist/index.js', 'dist/index.js'],
  ['node:internal/promise', 'node:internal/promise'],
  ['<anonymous>', '<anonymous>'],
  ['/home/alice/app.js', 'app.js'],
  ['../../home/alice/app.js', 'app.js'],
  ['dist/../../alice/app.js', 'app.js'],
  ['C:\\Users\\alice\\app.ts', 'app.ts'],
  ['D:/alice/app.mjs', 'app.mjs'],
  ['//host/share/app.js', 'app.js'],
  ['\\\\host\\share\\app.js', 'app.js'],
  ['file:///home/alice/app.js', 'app.js'],
  ['/home/alice/node_modules/pkg/a.js', 'node_modules/pkg/a.js'],
  ['https://host.example/app.js?token=a/secret.js', 'app.js'],
  ['dist/index.js?token=secret', 'dist/index.js'],
  ['/home/alice#1/app.js', undefined],
  ['/home/alice', undefined],
  ['index 0', undefined],
  ['data:text/javascript,private/secret.js', undefined],
  ['eval at <anonymous> (/home/alice/app.js:1:1), <anonymous>', undefined],
  [
    'eval at run (data:text/javascript,a/secret.js?x:1:1), <anonymous>',
    undefined,
  ],
])('reduces the file name %s to %s', (filename, expected) => {
  expect(redactedFrame({ filename })).toMatchObject({ filename: expected });
});

test('drops unsafe function names and source lines', () => {
  expect(
    redactedFrame({
      context_line: 'private',
      filename: 'dist/index.js',
      function: 'private@example.com',
    }),
  ).toStrictEqual({
    colno: undefined,
    filename: 'dist/index.js',
    function: '?',

    in_app: false,
    lineno: undefined,
    platform: undefined,
  });
});

test('drops the stack when a cleared message leaves its old header', () => {
  const stack = 'Error: old\n    at secret (/app/a.js:1:1)';

  expect(redactedFrames(withStack(stack, ''))).toStrictEqual([]);
  expect(
    redactedFrames(withStack('Error\n    at load (/app/a.js:1:2)', '')),
  ).toStrictEqual(['    at load (/app/a.js:1:2)']);
});

test('removes a query string before the SDK resolves the path', () => {
  expect(
    redactedFrames(
      withStack(
        'Error: private\n    at A.#b (/app/a.js?tag=x/../secret.js:1:2)',
      ),
    ),
  ).toStrictEqual(['    at A.#b (/app/a.js:1:2)']);
});
