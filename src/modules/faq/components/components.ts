import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  heading,
  HeadingLevel,
  subtext,
} from 'discord.js';

import { createCard, sectionDivider } from '@/common/components/card.js';
import {
  isButtonUrl,
  MAX_ACTION_ROW_BUTTONS,
  MAX_CARD_TEXT_LENGTH,
  truncateButtonLabel,
  truncateComponentText,
} from '@/common/utils/limits.js';
import { labels } from '@/translations/labels.js';

import type { Link } from '../schemas/Link.js';
import type { Question } from '../schemas/Question.js';

import { getButtonLinks, getNormalizedUrl } from '../utils/links.js';

// The most link buttons a card holds within Discord's component limit; a
// question with more lists its links as text.
export const MAX_LINK_BUTTONS = 25;

export const getQuestionComponent = (question: Question) => {
  const containerBuilder = createCard();

  containerBuilder
    .addTextDisplayComponents((textDisplay) =>
      textDisplay.setContent(heading(question.name, HeadingLevel.Two)),
    )
    .addSeparatorComponents(sectionDivider())
    .addTextDisplayComponents((textDisplay) =>
      textDisplay.setContent(question.content),
    );

  if (question.links !== null) {
    const linkEntries = getButtonLinks(question.links);

    if (linkEntries.length > 0) {
      containerBuilder.addSeparatorComponents(sectionDivider());

      for (let i = 0; i < linkEntries.length; i += MAX_ACTION_ROW_BUTTONS) {
        const chunk = linkEntries.slice(i, i + MAX_ACTION_ROW_BUTTONS);
        const actionRow = new ActionRowBuilder<ButtonBuilder>();

        for (const [name, url] of chunk) {
          actionRow.addComponents(
            new ButtonBuilder()
              .setLabel(truncateButtonLabel(name))
              .setURL(url)
              .setStyle(ButtonStyle.Link),
          );
        }

        containerBuilder.addActionRowComponents(actionRow);
      }
    }
  }

  return containerBuilder;
};

export const getLinkComponent = ({ description, name, url }: Link) => {
  const card = createCard();
  const normalizedUrl = getNormalizedUrl(url);
  const details = description?.trim() ?? '';

  // The address stays readable, so it can be checked and copied.
  card.addTextDisplayComponents((textDisplay) =>
    textDisplay.setContent(
      truncateComponentText(
        [
          heading(name, HeadingLevel.Two),
          subtext(`<${normalizedUrl}>`),
          ...(details.length > 0 ? [details] : []),
        ].join('\n'),
        MAX_CARD_TEXT_LENGTH,
      ),
    ),
  );

  if (isButtonUrl(normalizedUrl)) {
    card.addActionRowComponents((actionRow) =>
      actionRow.addComponents(
        new ButtonBuilder()
          .setLabel(labels.open)
          .setURL(normalizedUrl)
          .setStyle(ButtonStyle.Link),
      ),
    );
  }

  return card;
};
