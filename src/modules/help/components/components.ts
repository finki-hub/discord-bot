import { ButtonBuilder, ButtonStyle, heading, HeadingLevel } from 'discord.js';

import { getCommandMention } from '@/common/commands/utils.js';
import { createCard, sectionDivider } from '@/common/components/card.js';
import { about, aboutLinks } from '@/translations/about.js';

export const getAboutComponent = () => {
  const containerBuilder = createCard();

  containerBuilder
    .addTextDisplayComponents((textDisplay) =>
      textDisplay.setContent(heading(about.botName, HeadingLevel.Two)),
    )
    .addSeparatorComponents(sectionDivider())
    .addTextDisplayComponents((textDisplay) =>
      textDisplay.setContent(
        about.message(
          getCommandMention('help'),
          getCommandMention('questions'),
        ),
      ),
    )
    .addActionRowComponents((actionRow) =>
      actionRow.addComponents(
        aboutLinks().map(({ label, url }) =>
          new ButtonBuilder()
            .setLabel(label)
            .setURL(url)
            .setStyle(ButtonStyle.Link),
        ),
      ),
    );

  return containerBuilder;
};
