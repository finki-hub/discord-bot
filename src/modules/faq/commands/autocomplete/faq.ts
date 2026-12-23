import { type AutocompleteInteraction } from 'discord.js';

import { toChoices } from '@/common/commands/autocomplete.js';
import { getSearchableQuestions } from '@/modules/faq/utils/api.js';
import { suggestQuestions } from '@/modules/faq/utils/questionSearch.js';

export const name = 'faq';

export const execute = async (interaction: AutocompleteInteraction) => {
  const focused = interaction.options.getFocused(true);

  const questions = await getSearchableQuestions();

  if (questions === null) {
    await interaction.respond([]);
    return;
  }

  await interaction.respond(
    toChoices(suggestQuestions(questions, focused.value)),
  );
};
