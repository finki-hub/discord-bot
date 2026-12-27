import { codeBlock, unorderedList } from 'discord.js';

import { localized, translations } from './dictionaries.js';

export const commandDescriptions = localized((t) => t.commandDescriptions);

// The descriptions of commands that only hold others, which /help leaves out.
export const commandGroupDescriptions = localized(
  (t) => t.commandGroupDescriptions,
);

// The entries of a message's right-click menu, under Apps.
export const contextCommandNames = localized((t) => t.contextCommandNames);

export const optionDescriptions = localized((t) => t.optionDescriptions);

export const commandResponses = localized((t) => t.commandResponses);

// "18.01.2027"
export const fullDate = (isoDate: string): string =>
  isoDate.split('-').toReversed().join('.');

export const commandResponseFunctions = localized(
  (t) => t.commandResponseFunctions,
);

export const commandErrors = localized((t) => t.commandErrors);

export const commandErrorFunctions = {
  freeQuotaExhausted: (resetsAt?: string) => {
    if (resetsAt === undefined) {
      return commandErrors.freeQuotaExhausted;
    }

    let resetInstant: Temporal.Instant;
    try {
      resetInstant = Temporal.Instant.from(resetsAt);
    } catch {
      return commandErrors.freeQuotaExhausted;
    }

    const { commandErrorTexts, formats } = translations();

    return commandErrorTexts.freeQuotaExhaustedUntil(
      resetInstant.toLocaleString(formats.locale, {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone: 'UTC',
      }),
    );
  },

  invalidConfiguration: (error: unknown) =>
    // @ts-expect-error error is unknown
    `${translations().commandErrorTexts.invalidConfiguration} ${codeBlock('json', error)}`,

  // The nearest entries to what was not found, if any.
  withNearest: (error: string, nearest: string[]) =>
    nearest.length === 0
      ? error
      : `${error} ${translations().commandErrorTexts.nearest}\n${unorderedList(nearest)}`,
};
