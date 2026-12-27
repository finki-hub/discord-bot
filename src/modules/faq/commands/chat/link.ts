import {
  type ChatInputCommandInteraction,
  MessageFlags,
  SlashCommandBuilder,
} from 'discord.js';

import { userOption } from '@/common/commands/chat.js';
import { getMentionComponent } from '@/common/components/mention.js';
import { recordResult } from '@/common/services/interactionResult.js';
import { nearestEntries } from '@/common/utils/entrySearch.js';
import {
  allowedMentions,
  safeEphemeralReplyToInteraction,
} from '@/common/utils/messages.js';
import { getLinkComponent } from '@/modules/faq/components/components.js';
import { getSearchableLinks } from '@/modules/faq/utils/api.js';
import {
  getClosestLink,
  missingEntryOutcome,
} from '@/modules/faq/utils/search.js';
import {
  commandDescriptions,
  commandErrorFunctions,
  commandErrors,
  optionDescriptions,
} from '@/translations/commands.js';
import { localizations } from '@/translations/dictionaries.js';

export const name = 'link';

export const data = new SlashCommandBuilder()
  .setName(name)
  .setDescription(commandDescriptions[name])
  .setDescriptionLocalizations(
    localizations((t) => t.commandDescriptions[name]),
  )
  .addStringOption((option) =>
    option
      .setName('link')
      .setDescription(optionDescriptions.link)
      .setDescriptionLocalizations(
        localizations((t) => t.optionDescriptions.link),
      )
      .setRequired(true)
      .setAutocomplete(true),
  )
  .addUserOption(userOption);

export const execute = async (interaction: ChatInputCommandInteraction) => {
  const keyword = interaction.options.getString('link', true);
  const user = interaction.options.getUser('user');

  const parsedKeyword = Number(keyword);
  const query =
    Number.isSafeInteger(parsedKeyword) && parsedKeyword > 0
      ? parsedKeyword
      : keyword;
  const link = await getClosestLink(query);

  if (link === null) {
    const links = await getSearchableLinks();
    const outcome = missingEntryOutcome(links, query);
    const nearest =
      outcome === 'not_found' && typeof query === 'string'
        ? nearestEntries(links ?? [], query)
        : [];

    await safeEphemeralReplyToInteraction(
      interaction,
      commandErrorFunctions.withNearest(commandErrors.linkNotFound, nearest),
    );
    recordResult(interaction, { outcome });

    return;
  }

  recordResult(interaction, { item: link.name, outcome: 'ok' });

  await interaction.editReply({
    ...allowedMentions(user ? [user.id] : []),
    components: [
      ...(user ? [getMentionComponent(user)] : []),
      getLinkComponent(link),
    ],
    flags: MessageFlags.IsComponentsV2,
  });
};
