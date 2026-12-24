import { contextCommandNames } from './commands.js';

export const componentMessages = {
  allCommands: [
    'Ова се сите достапни команди за вас. Командите може да ги повикате во овој сервер, или во приватна порака.',
    `За одговор на нечија порака, притиснете со десен клик на неа (на телефон, задржете ја) и изберете **Apps** → **${contextCommandNames.prompt}**, или **${contextCommandNames.promptPrivate}** ако сакате само вие да го видите одговорот.`,
  ].join('\n\n'),
};

export const componentMessageFunctions = {
  allLinks: (command: string) =>
    `Ова се сите достапни линкови. Истите можете да ги добиете посебно со ${command}.`,
  allQuestions: (command: string) =>
    `Ова се сите достапни прашања. Користете ${command} за да ги добиете одговорите.`,
};

export const ticketCreateComponents = {
  descriptionLabel: 'Опис на прашањето или проблемот',
  placeholder: 'Напишете што повеќе детали за да можат надлежните да помогнат.',
  title: 'Нов тикет',
  titleLabel: 'Наслов на тикетот',
  titlePlaceholder: 'Напишете краток наслов',
} as const;

export const feedbackReasonComponents = {
  button: 'Наведи причина',
  commentLabel: 'Коментар (по избор)',
  reasonLabel: 'Причина',
  reasons: {
    incomplete: 'Нецелосно',
    // eslint-disable-next-line camelcase -- keys are the API's reason values
    off_topic: 'Не одговара на прашањето',
    other: 'Друго',
    outdated: 'Застарено',
    wrong: 'Неточно',
  },
  title: 'Што не беше во ред?',
} as const;
