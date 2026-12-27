import { type AutocompleteInteraction } from 'discord.js';

import { toChoices } from '@/common/commands/autocomplete.js';
import { sessionDisplayName } from '@/modules/session/utils/names.js';
import { suggestSessions } from '@/modules/session/utils/search.js';

export const name = 'session';

export const execute = async (interaction: AutocompleteInteraction) => {
  const focused = interaction.options.getFocused(true);

  await interaction.respond(
    toChoices(suggestSessions(focused.value), sessionDisplayName),
  );
};
