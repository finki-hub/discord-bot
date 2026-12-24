import {
  type ChatInputCommandInteraction,
  MessageFlags,
  SlashCommandBuilder,
} from 'discord.js';

import { getMentionComponent } from '@/common/components/mention.js';
import {
  cardDetailsOutcome,
  trackCardDetails,
} from '@/common/services/analytics.js';
import {
  missingOutcome,
  recordResult,
} from '@/common/services/interactionResult.js';
import { safeEphemeralReplyToInteraction } from '@/common/utils/messages.js';
import { getCourseComponent } from '@/modules/course/components/components.js';
import {
  getCourse,
  getCourseNameVariants,
} from '@/modules/course/utils/data.js';
import {
  courseChannelText,
  getCourseDetails,
} from '@/modules/course/utils/details.js';
import {
  getClosestCourse,
  getNearestCourses,
} from '@/modules/course/utils/search.js';
import {
  commandDescriptions,
  commandErrorFunctions,
  commandErrors,
  optionDescriptions,
} from '@/translations/commands.js';

export const name = 'course';

export const data = new SlashCommandBuilder()
  .setName(name)
  .setDescription(commandDescriptions[name])
  .addStringOption((option) =>
    option
      .setName('course')
      .setDescription('Предмет')
      .setRequired(true)
      .setAutocomplete(true),
  )
  .addUserOption((option) =>
    option
      .setName('user')
      .setDescription(optionDescriptions.user)
      .setRequired(false),
  );

export const execute = async (interaction: ChatInputCommandInteraction) => {
  const courseName = interaction.options.getString('course');

  if (courseName === null) {
    await safeEphemeralReplyToInteraction(
      interaction,
      commandErrors.courseNotFound,
    );
    return;
  }

  const closestCourseName = getClosestCourse(courseName);

  if (closestCourseName === null) {
    recordResult(interaction, {
      outcome: missingOutcome(getCourseNameVariants()),
    });
    await safeEphemeralReplyToInteraction(
      interaction,
      commandErrorFunctions.withNearest(
        commandErrors.courseNotFound,
        getNearestCourses(courseName),
      ),
    );
    return;
  }

  const course = getCourse(closestCourseName);

  if (course === undefined) {
    await safeEphemeralReplyToInteraction(
      interaction,
      commandErrors.courseNotFound,
    );
    return;
  }

  recordResult(interaction, { item: course.name, outcome: 'ok' });

  const startedAt = Date.now();
  const details = await getCourseDetails(course.name);

  trackCardDetails(interaction.user.id, {
    card: 'course',
    durationMs: Date.now() - startedAt,
    outcome: cardDetailsOutcome(
      details && details.channels.length + details.unlocks.length > 0,
    ),
    source: 'directus',
  });
  const user = interaction.options.getUser('user');

  await interaction.editReply({
    components: [
      ...(user ? [getMentionComponent(user)] : []),
      getCourseComponent(course, {
        accreditations: details?.accreditations,
        // The channels are the server's: a DM card leaves them out.
        channels: interaction.inGuild()
          ? (details?.channels ?? [])
              .map((channel) => courseChannelText(channel))
              .filter((text) => text !== null)
          : [],
        unlocks: details?.unlocks ?? [],
      }),
    ],
    flags: MessageFlags.IsComponentsV2,
  });
};
