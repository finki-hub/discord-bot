import { type ButtonInteraction, MessageFlags } from 'discord.js';

import {
  followUpRows,
  rowsWithoutFollowUps,
} from '@/modules/chat/utils/followUp.js';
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

// A question that got no answer can be pressed again.
const offerAgain = async (
  interaction: ButtonInteraction,
  questions: ReturnType<typeof followUpRows>,
) => {
  try {
    const current = await interaction.fetchReply();
    await interaction.editReply({
      components: [...rowsWithoutFollowUps(current), ...questions],
    });
  } catch {
    // Best-effort: the answer may be deleted, or the press too long ago.
  }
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
    const heading = commandResponseFunctions.followUpAsked(user.id, question);
    const asked = await message.reply({
      allowedMentions: { parse: [], repliedUser: false },
      content: heading,
    });
    // The answer may have been rated since the press.
    const current = await interaction.fetchReply();
    const questions = followUpRows(current);
    await interaction.editReply({ components: rowsWithoutFollowUps(current) });
    const answered = await continueConversation({
      author: user,
      conversation,
      heading,
      message: asked,
      prompt: question,
      surface: 'follow_up',
    });
    if (!answered) {
      await offerAgain(interaction, questions);
    }
  } finally {
    pressed.delete(message.id);
    finish();
  }
};
