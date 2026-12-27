import {
  type ChatInputCommandInteraction,
  MessageFlags,
  SlashCommandBuilder,
} from 'discord.js';

import { userOption } from '@/common/commands/chat.js';
import { getMentionComponent } from '@/common/components/mention.js';
import {
  missingOutcome,
  recordResult,
} from '@/common/services/interactionResult.js';
import { safeEphemeralReplyToInteraction } from '@/common/utils/messages.js';
import { getRooms, getRoomTimetable } from '@/modules/room/utils/data.js';
import { getRoomStaff } from '@/modules/room/utils/staff.js';
import {
  commandDescriptions,
  commandErrorFunctions,
  commandErrors,
  optionDescriptions,
} from '@/translations/commands.js';
import { localizations } from '@/translations/dictionaries.js';

import { getRoomComponent } from '../components/components.js';
import { getClosestRoom, getNearestRooms } from './search.js';

export const getCommonCommand = (name: keyof typeof commandDescriptions) => ({
  data: new SlashCommandBuilder()
    .setName(name)
    .setDescription(commandDescriptions[name])
    .setDescriptionLocalizations(
      localizations((t) => t.commandDescriptions[name]),
    )
    .addStringOption((option) =>
      option
        .setName('room')
        .setDescription(optionDescriptions.room)
        .setDescriptionLocalizations(
          localizations((t) => t.optionDescriptions.room),
        )
        .setRequired(true)
        .setAutocomplete(true),
    )
    .addUserOption(userOption),

  execute: async (interaction: ChatInputCommandInteraction) => {
    const room = interaction.options.getString('room', true);
    const user = interaction.options.getUser('user');

    const closestRoom = getClosestRoom(room) ?? '';

    const charPos = closestRoom.indexOf('(');
    const roomName =
      charPos === -1 ? closestRoom : closestRoom.slice(0, charPos).trim();
    const rooms = getRooms().filter(
      (cl) => cl.name.toLowerCase() === roomName.toLowerCase(),
    );

    const [firstRoom] = rooms;

    if (firstRoom === undefined) {
      recordResult(interaction, { outcome: missingOutcome(getRooms()) });
      await safeEphemeralReplyToInteraction(
        interaction,
        commandErrorFunctions.withNearest(
          commandErrors.roomNotFound,
          getNearestRooms(room),
        ),
      );

      return;
    }

    recordResult(interaction, { item: firstRoom.name, outcome: 'ok' });
    await interaction.editReply({
      components: [
        ...(user ? [getMentionComponent(user)] : []),
        ...rooms.map((match) =>
          getRoomComponent(match, {
            staff: getRoomStaff(match),
            timetable: getRoomTimetable(match),
          }),
        ),
      ],
      flags: MessageFlags.IsComponentsV2,
    });
  },
});
