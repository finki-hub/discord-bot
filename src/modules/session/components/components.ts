import { ButtonBuilder, ButtonStyle, heading, HeadingLevel } from 'discord.js';

import { createCard } from '@/common/components/card.js';
import { labels } from '@/translations/labels.js';

import { sessionDisplayName } from '../utils/names.js';

// Midterm weeks are named like "2025/2026 Зимски - Втор Колоквиум", exam
// sessions like "2025/2026 Јуни".
const scheduleLabel = (name: string) =>
  name.toLowerCase().includes('колоквиум')
    ? labels.midtermSchedule
    : labels.examSessionSchedule;

export const getSessionComponent = (name: string, url: string) =>
  createCard()
    .addTextDisplayComponents((textDisplay) =>
      textDisplay.setContent(
        `${heading(sessionDisplayName(name), HeadingLevel.Two)}\n${scheduleLabel(name)}`,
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
