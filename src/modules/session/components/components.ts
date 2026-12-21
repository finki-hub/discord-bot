import { ButtonBuilder, ButtonStyle, heading, HeadingLevel } from 'discord.js';

import type { ComingSession } from '@/modules/session/utils/coming.js';

import { createCard } from '@/common/components/card.js';
import { commandResponseFunctions } from '@/translations/commands.js';
import { labels } from '@/translations/labels.js';

export const getSessionComponent = (
  name: string,
  url: string,
  coming: ComingSession | null = null,
) => {
  const note =
    coming === null
      ? ''
      : `\n\n${commandResponseFunctions.sessionNotPublished(coming)}`;

  return createCard()
    .addTextDisplayComponents((textDisplay) =>
      textDisplay.setContent(
        `${heading(name, HeadingLevel.Two)}\n${labels.sessionSchedule}${note}`,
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
};
