import { type AutocompleteInteraction } from 'discord.js';

import { createAutocompleteOptions } from '@/common/commands/autocomplete.js';
import { getCourseOptions } from '@/modules/course/utils/search.js';

export const name = 'course';

export const execute = async (interaction: AutocompleteInteraction) => {
  const focused = interaction.options.getFocused(true);

  await interaction.respond(
    createAutocompleteOptions(getCourseOptions(), focused.value),
  );
};
