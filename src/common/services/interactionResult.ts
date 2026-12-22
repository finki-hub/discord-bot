// What came of an interaction that did not fail with an exception:
// - `error`: a failure the command handled itself
// - `not_found`: nothing matches what was asked for
// - `rejected`: the asker's own key or quota did not allow it
// - `unavailable`: the data or the service behind it could not be reached
export type InteractionOutcome =
  'error' | 'not_found' | 'ok' | 'rejected' | 'unavailable';

type InteractionResult = {
  readonly errorType?: string;
  // The official name of what was shown. Never what the user typed.
  readonly item?: string;
  readonly outcome: InteractionOutcome;
};

const results = new WeakMap<object, InteractionResult>();

// Told by a command about its own interaction, for the handler that ran it to
// report. A command that says nothing went well.
export const recordResult = (
  interaction: object,
  result: InteractionResult,
) => {
  results.set(interaction, result);
};

export const resultOf = (interaction: object): InteractionResult =>
  results.get(interaction) ?? { outcome: 'ok' };

// Nothing matches in a list that is loaded, or there is no list to match in.
export const missingOutcome = (entries: readonly unknown[]) =>
  entries.length === 0 ? 'unavailable' : 'not_found';
