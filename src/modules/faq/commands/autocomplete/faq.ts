import { type AutocompleteInteraction } from 'discord.js';

import { toChoices } from '@/common/commands/autocomplete.js';
import { suggestEntries } from '@/common/utils/entrySearch.js';
import { getSearchableQuestions } from '@/modules/faq/utils/api.js';

export const name = 'faq';

export const execute = async (interaction: AutocompleteInteraction) => {
  const focused = interaction.options.getFocused(true);

  const questions = await getSearchableQuestions();

  if (questions === null) {
    await interaction.respond([]);
    return;
  }

  await interaction.respond(
    toChoices(suggestEntries(questions, focused.value)),
  );
};
