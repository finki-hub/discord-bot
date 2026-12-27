import type { Message } from 'discord.js';

import { expect, test } from 'vitest';

import { buildFeedbackReasonModal } from '@/modules/chat/utils/feedback.js';
import {
  getTicketCreateModal,
  getTicketPanelComponent,
} from '@/modules/ticket/components/components.js';
import {
  buildTicketReminder,
  getReminderDetails,
  isTicketReminder,
} from '@/modules/ticket/utils/inactivity.js';
import { isTicketRequest } from '@/modules/ticket/utils/messages.js';
import { LANGUAGES, withLanguage } from '@/translations/language.js';
import { ticketMessageFunctions } from '@/translations/tickets.js';

// A server can change its language while a ticket is open, so these are read
// outside of it.
test.each(LANGUAGES)('recognizes a ticket opened in %s', (language) => {
  const message = {
    author: { bot: true },
    components: [],
    content: withLanguage(language, () =>
      ticketMessageFunctions.ticketRequestHeader('100', '<@&200>'),
    ),
    embeds: [],
  } as unknown as Message;

  expect(isTicketRequest(message)).toBe(true);
});

test.each(LANGUAGES)('recognizes a reminder sent in %s', (language) => {
  const { footer, timestamp } = withLanguage(language, () =>
    buildTicketReminder(1_000, '3d', 3),
  ).toJSON();
  const message = {
    author: { bot: true },
    embeds: [{ footer, timestamp }],
  } as unknown as Message;

  expect(isTicketReminder(message)).toBe(true);
  expect(getReminderDetails(message)).toEqual({ baseline: 1_000, stage: '3d' });
});

test.each(LANGUAGES)(
  'the forms and the panel fit Discord in %s',
  (language) => {
    withLanguage(language, () => {
      expect(() => getTicketCreateModal('support').toJSON()).not.toThrow();
      expect(() => buildFeedbackReasonModal('response').toJSON()).not.toThrow();
      expect(() =>
        getTicketPanelComponent([
          { id: 'support', name: 'Support', roles: ['200'] },
        ]).toJSON(),
      ).not.toThrow();
    });
  },
);
