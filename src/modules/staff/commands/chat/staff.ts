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
import { getCoursesTaughtBy } from '@/modules/course/utils/taught.js';
import { getStaffComponent } from '@/modules/staff/components/components.js';
import { getConsultations } from '@/modules/staff/utils/consultations.js';
import { getStaff, getStaffTimetable } from '@/modules/staff/utils/data.js';
import {
  getClosestStaff,
  getNearestStaff,
} from '@/modules/staff/utils/search.js';
import {
  commandDescriptions,
  commandErrorFunctions,
  commandErrors,
  optionDescriptions,
} from '@/translations/commands.js';

export const name = 'staff';

export const data = new SlashCommandBuilder()
  .setName(name)
  .setDescription(commandDescriptions[name])
  .addStringOption((option) =>
    option
      .setName('professor')
      .setDescription('Професор')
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
  const professor = interaction.options.getString('professor', true);
  const user = interaction.options.getUser('user');

  const closestStaff = getClosestStaff(professor);

  const information = getStaff().find(
    (staff) => staff.name.toLowerCase() === closestStaff?.toLowerCase(),
  );

  if (information === undefined) {
    recordResult(interaction, { outcome: missingOutcome(getStaff()) });
    await safeEphemeralReplyToInteraction(
      interaction,
      commandErrorFunctions.withNearest(
        commandErrors.staffNotFound,
        getNearestStaff(professor),
      ),
    );

    return;
  }

  const startedAt = Date.now();
  const consultations = await getConsultations(information.name);

  trackCardDetails(interaction.user.id, {
    card: 'staff',
    durationMs: Date.now() - startedAt,
    outcome: cardDetailsOutcome(
      consultations && consultations.slots.length > 0,
    ),
    source: 'mcp',
  });

  await interaction.editReply({
    components: [
      ...(user ? [getMentionComponent(user)] : []),
      getStaffComponent(information, {
        consultations,
        courses: getCoursesTaughtBy(information.name),
        timetable: getStaffTimetable(information),
      }),
    ],
    flags: MessageFlags.IsComponentsV2,
  });
};
