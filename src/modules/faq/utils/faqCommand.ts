import {
  type ChatInputCommandInteraction,
  heading,
  HeadingLevel,
  hyperlink,
  MessageFlags,
  SlashCommandBuilder,
} from 'discord.js';

import { userOption } from '@/common/commands/chat.js';
import { getMentionComponent } from '@/common/components/mention.js';
import { recordResult } from '@/common/services/interactionResult.js';
import { nearestEntries } from '@/common/utils/entrySearch.js';
import { MAX_COMPONENT_TEXT_LENGTH } from '@/common/utils/limits.js';
import {
  safeEphemeralReplyToInteraction,
  safeReplyToInteraction,
} from '@/common/utils/messages.js';
import {
  commandDescriptions,
  commandErrorFunctions,
  commandErrors,
  commandResponseFunctions,
  optionDescriptions,
} from '@/translations/commands.js';
import { localizations } from '@/translations/dictionaries.js';

import {
  getQuestionComponent,
  MAX_LINK_BUTTONS,
} from '../components/components.js';
import { getSearchableQuestions } from './api.js';
import { getButtonLinks, getNormalizedUrl } from './links.js';
import { getClosestQuestion, missingEntryOutcome } from './search.js';

export const getCommonCommand = (name: keyof typeof commandDescriptions) => ({
  data: new SlashCommandBuilder()
    .setName(name)
    .setDescription(commandDescriptions[name])
    .setDescriptionLocalizations(
      localizations((t) => t.commandDescriptions[name]),
    )
    .addStringOption((option) =>
      option
        .setName('question')
        .setDescription(optionDescriptions.question)
        .setDescriptionLocalizations(
          localizations((t) => t.optionDescriptions.question),
        )
        .setRequired(true)
        .setAutocomplete(true),
    )
    .addUserOption(userOption),

  execute: async (interaction: ChatInputCommandInteraction) => {
    const keyword = interaction.options.getString('question', true);
    const user = interaction.options.getUser('user');

    const parsedKeyword = Number(keyword);
    const query =
      Number.isSafeInteger(parsedKeyword) && parsedKeyword > 0
        ? parsedKeyword
        : keyword;
    const question = await getClosestQuestion(query);

    if (question === null) {
      const questions = await getSearchableQuestions();
      const outcome = missingEntryOutcome(questions, query);
      const nearest =
        outcome === 'not_found' && typeof query === 'string'
          ? nearestEntries(questions ?? [], query)
          : [];

      await safeEphemeralReplyToInteraction(
        interaction,
        commandErrorFunctions.withNearest(commandErrors.faqNotFound, nearest),
      );
      recordResult(interaction, { outcome });

      return;
    }

    recordResult(interaction, { item: question.name, outcome: 'ok' });

    const title = heading(question.name, HeadingLevel.Two);
    const mention = user ? commandResponseFunctions.commandFor(user.id) : '';

    if (
      title.length + question.content.length + mention.length >
        MAX_COMPONENT_TEXT_LENGTH ||
      getButtonLinks(question.links).length > MAX_LINK_BUTTONS
    ) {
      const links = Object.entries(question.links ?? {})
        .filter(([name, url]) => name !== '' && url !== '')
        .map(([name, url]) => hyperlink(name, getNormalizedUrl(url)))
        .join('\n');

      await safeReplyToInteraction(
        interaction,
        [mention, title, question.content, links].filter(Boolean).join('\n\n'),
        { mentionUserIds: user ? [user.id] : [] },
      );

      return;
    }

    await interaction.editReply({
      allowedMentions: {
        parse: [],
        users: user ? [user.id] : [],
      },
      components: [
        ...(user ? [getMentionComponent(user)] : []),
        getQuestionComponent(question),
      ],
      flags: MessageFlags.IsComponentsV2,
    });
  },
});
