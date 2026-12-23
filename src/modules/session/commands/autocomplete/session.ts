import { type AutocompleteInteraction } from 'discord.js';

import { toChoices } from '@/common/commands/autocomplete.js';
import { suggestSessions } from '@/modules/session/utils/search.js';

export const name = 'session';

export const execute = async (interaction: AutocompleteInteraction) => {
  const focused = interaction.options.getFocused(true);

  await interaction.respond(toChoices(suggestSessions(focused.value)));
};
