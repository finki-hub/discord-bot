import { hyperlink, subtext } from 'discord.js';

import type { Link } from '@/modules/faq/schemas/Link.js';
import type { Question } from '@/modules/faq/schemas/Question.js';

import { getCommandMention } from '@/common/commands/utils.js';
import { getPaginationComponent } from '@/common/components/pagination.js';
import { getNormalizedUrl } from '@/modules/faq/utils/links.js';
import { commandDescriptions } from '@/translations/commands.js';
import { componentMessageFunctions } from '@/translations/components.js';
import { clientDictionary } from '@/translations/dictionaries.js';
import { labels } from '@/translations/labels.js';

import { ENTRIES_PER_PAGE } from '../utils/constants.js';

const LIST_COMMANDS_BUTTON_ID = 'listCommands';
const LIST_LINKS_BUTTON_ID = 'listLinks';
const LIST_QUESTIONS_BUTTON_ID = 'listQuestions';

// `locale` is the language of the reader's Discord client, which names the
// commands of the right-click menu.
export const getListCommandsComponent = (
  commands: string[],
  page: number,
  locale?: string,
) =>
  getPaginationComponent({
    buttonId: LIST_COMMANDS_BUTTON_ID,
    description: componentMessageFunctions.allCommands(
      clientDictionary(locale).contextCommandNames,
    ),
    entries: commands.map(
      (command) =>
        `${getCommandMention(command)}\n${subtext(commandDescriptions[command as keyof typeof commandDescriptions])}`,
    ),
    entriesLabel: labels.commands,
    page,
    pageSize: ENTRIES_PER_PAGE,
    title: labels.commands,
  });

export const getListLinksComponent = (links: Link[], page: number) =>
  getPaginationComponent({
    buttonId: LIST_LINKS_BUTTON_ID,
    description: componentMessageFunctions.allLinks(getCommandMention('link')),
    entries: links.map(
      (link, index) =>
        `${index + 1}. ${hyperlink(link.name, getNormalizedUrl(link.url))}`,
    ),
    entriesLabel: labels.links,
    page,
    pageSize: ENTRIES_PER_PAGE,
    title: labels.links,
  });

export const getListQuestionsComponent = (
  questions: Question[],
  page: number,
) =>
  getPaginationComponent({
    buttonId: LIST_QUESTIONS_BUTTON_ID,
    description: componentMessageFunctions.allQuestions(
      getCommandMention('faq'),
    ),
    entries: questions.map(
      (question, index) => `${index + 1}. ${question.name}`,
    ),
    entriesLabel: labels.questions,
    page,
    pageSize: ENTRIES_PER_PAGE,
    title: labels.questions,
  });
