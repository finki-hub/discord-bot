import { ButtonBuilder, ButtonStyle, heading, HeadingLevel } from 'discord.js';

import { createCard } from '@/common/components/card.js';
import { labels } from '@/translations/labels.js';

export const getSessionComponent = (name: string, url: string) =>
  createCard()
    .addTextDisplayComponents((textDisplay) =>
      textDisplay.setContent(
        `${heading(name, HeadingLevel.Two)}\n${labels.sessionSchedule}`,
      ),
    )
    .addActionRowComponents((actionRow) =>
      actionRow.addComponents(
        new ButtonBuilder()
          .setLabel(labels.downloadSchedule)
          .setURL(url)
          .setStyle(ButtonStyle.Link),
      ),
    );
