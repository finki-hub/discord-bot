import { type ButtonInteraction, MessageFlags } from 'discord.js';

import { rowsWithoutFollowUps } from '@/modules/chat/utils/followUp.js';
import {
  continueConversation,
  resolveConversation,
} from '@/modules/chat/utils/reply.js';
import {
  commandErrors,
  commandResponseFunctions,
  commandResponses,
} from '@/translations/commands.js';

export const name = 'chatFollowUp';

// Answers whose follow-up is being asked, so a second press does not ask another.
const pressed = new Set<string>();

const refuse = async (interaction: ButtonInteraction, content: string) => {
  await interaction.reply({ content, flags: MessageFlags.Ephemeral });
};

export const execute = async (
  interaction: ButtonInteraction,
  args: string[],
) => {
  const { component, message, user } = interaction;
  const question = 'label' in component ? component.label : null;
  const askerId = args[1];

  if (!question || askerId === undefined) {
    await refuse(interaction, commandErrors.commandError);
    return;
  }

  if (user.id !== askerId) {
    await refuse(interaction, commandErrors.followUpNotYours);
    return;
  }

  const conversation = resolveConversation(message, message.id);
  if (conversation === null) {
    await refuse(interaction, commandResponses.chatConversationLost);
    return;
  }

  // Deferred, not updated: a later error must not replace the answer's text.
  await interaction.deferUpdate();
  if (pressed.has(message.id)) {
    return;
  }

  pressed.add(message.id);
  try {
    await interaction.editReply({ components: rowsWithoutFollowUps(message) });
    const asked = await message.reply({
      allowedMentions: { parse: [], repliedUser: false },
      content: commandResponseFunctions.followUpAsked(user.id, question),
    });
    await continueConversation({
      author: user,
      conversation,
      message: asked,
      prompt: question,
      surface: 'follow_up',
    });
  } finally {
    pressed.delete(message.id);
  }
};
