import { type ButtonInteraction, MessageFlags } from 'discord.js';

import { rowsWithoutFollowUps } from '@/modules/chat/utils/followUp.js';
import {
  continueConversation,
  holdConversation,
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

  if (pressed.has(message.id)) {
    await interaction.deferUpdate();
    return;
  }

  const finish = holdConversation(conversation, user.id);
  if (finish === null) {
    await refuse(interaction, commandErrors.llmUnavailable);
    return;
  }

  pressed.add(message.id);
  try {
    // Deferred, not updated: a later error must not replace the answer's text.
    await interaction.deferUpdate();
    const asked = await message.reply({
      allowedMentions: { parse: [], repliedUser: false },
      content: commandResponseFunctions.followUpAsked(user.id, question),
    });
    // The answer may have been rated since the press.
    await interaction.editReply({
      components: rowsWithoutFollowUps(await interaction.fetchReply()),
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
    finish();
  }
};
