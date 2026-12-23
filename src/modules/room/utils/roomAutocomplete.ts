import { type AutocompleteInteraction } from 'discord.js';

import { toChoices } from '@/common/commands/autocomplete.js';
import { suggestRooms } from '@/modules/room/utils/search.js';

export const handleRoomAutocomplete = async (
  interaction: AutocompleteInteraction,
) => {
  const focused = interaction.options.getFocused(true);

  await interaction.respond(toChoices(suggestRooms(focused.value)));
};
