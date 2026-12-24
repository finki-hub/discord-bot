import { type AutocompleteInteraction } from 'discord.js';

import { toChoices } from '@/common/commands/autocomplete.js';
import { suggestOrNearest } from '@/common/utils/entrySearch.js';
import { getSearchableLinks } from '@/modules/faq/utils/api.js';

export const name = 'link';

export const execute = async (interaction: AutocompleteInteraction) => {
  const focused = interaction.options.getFocused(true);

  const links = await getSearchableLinks();

  if (links === null) {
    await interaction.respond([]);
    return;
  }

  await interaction.respond(toChoices(suggestOrNearest(links, focused.value)));
};
