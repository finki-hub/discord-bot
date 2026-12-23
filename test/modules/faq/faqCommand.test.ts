import { type ChatInputCommandInteraction, MessageFlags } from 'discord.js';
import { beforeEach, describe, expect, test, vi } from 'vitest';

import type { SearchableEntry } from '@/common/utils/entrySearch.js';
import type { Question } from '@/modules/faq/schemas/Question.js';

import { resultOf } from '@/common/services/interactionResult.js';
import { getCommonCommand } from '@/modules/faq/utils/faqCommand.js';
import {
  commandErrors,
  commandResponseFunctions,
} from '@/translations/commands.js';

const mocks = vi.hoisted(() => ({
  getClosestQuestion:
    vi.fn<() => Promise<null | Pick<Question, 'content' | 'links' | 'name'>>>(),
  getSearchableQuestions: vi.fn<() => Promise<null | SearchableEntry[]>>(),
}));

vi.mock('@/modules/faq/utils/search.js', async (importActual) => ({
  ...(await importActual<object>()),
  getClosestQuestion: mocks.getClosestQuestion,
}));
vi.mock('@/modules/faq/utils/api.js', () => ({
  getSearchableQuestions: mocks.getSearchableQuestions,
}));

const createInteraction = (userId: null | string = null, text = 'FAQ') => {
  const deleteReply = vi.fn<() => Promise<void>>(async () => {});
  const editReply = vi.fn<(payload: unknown) => Promise<void>>(async () => {});
  const followUp = vi.fn<(payload: unknown) => Promise<void>>(async () => {});
  const interaction = {
    deferred: true,
    deleteReply,
    editReply,
    followUp,
    options: {
      getString: () => text,
      getUser: () => (userId ? { id: userId } : null),
    },
  } as unknown as ChatInputCommandInteraction;

  return { deleteReply, editReply, followUp, interaction };
};

const setQuestion = (content: string, links: Question['links'] = null) => {
  mocks.getClosestQuestion.mockResolvedValue({
    content,
    links,
    name: 'FAQ',
  });
};

describe('/faq long answers', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test('keeps components at the combined 4000-character boundary', async () => {
    setQuestion('a'.repeat(3_994));
    const { editReply, followUp, interaction } = createInteraction();

    await getCommonCommand('faq').execute(interaction);

    expect(editReply).toHaveBeenCalledWith({
      allowedMentions: { parse: [], users: [] },
      components: [expect.anything()],
      flags: MessageFlags.IsComponentsV2,
    });
    expect(followUp).not.toHaveBeenCalled();
  });

  test.each([3_995, 4_281])(
    'sends a %i-character answer in full through the existing reply helper',
    async (length: number) => {
      const content = 'а'.repeat(length);
      setQuestion(content, {
        '': 'ignored.example',
        Guide: 'example.com/guide',
      });
      const { editReply, followUp, interaction } = createInteraction();

      await getCommonCommand('faq').execute(interaction);

      const payloads = [...editReply.mock.calls, ...followUp.mock.calls].map(
        ([payload]) => payload as { content: string; flags?: number },
      );
      expect(followUp).toHaveBeenCalled();
      expect(payloads.map((payload) => payload.content).join('')).toBe(
        `## FAQ\n\n${content}\n\n[Guide](https://example.com/guide)`,
      );
      for (const payload of payloads) {
        expect(payload.content.length).toBeLessThanOrEqual(2_000);
        expect(payload.flags).toBeUndefined();
      }
    },
  );

  test('includes mention overhead in the budget and sends the mention once', async () => {
    setQuestion('a'.repeat(3_994));
    const userId = '123456789012345678';
    const { editReply, followUp, interaction } = createInteraction(userId);

    await getCommonCommand('faq').execute(interaction);

    const contents = [...editReply.mock.calls, ...followUp.mock.calls].map(
      ([payload]) => (payload as { content: string }).content,
    );
    expect(contents[0]).toBe(
      `${commandResponseFunctions.commandFor(userId)}\n\n## FAQ\n\n`,
    );
    expect(contents.join('').split(`<@${userId}>`)).toHaveLength(2);
    expect(followUp).toHaveBeenCalled();
  });
});

const ask = async (text: string, available: null | SearchableEntry[]) => {
  mocks.getClosestQuestion.mockResolvedValue(null);
  mocks.getSearchableQuestions.mockResolvedValue(available);
  const { deleteReply, followUp, interaction } = createInteraction(null, text);

  await getCommonCommand('faq').execute(interaction);

  // Only the asker sees it, instead of the public reply.
  expect(deleteReply).toHaveBeenCalledOnce();

  return { outcome: resultOf(interaction).outcome, reply: followUp };
};

describe('/faq without a match', () => {
  const questions = [
    { content: 'Види го распоредот.', name: 'Испитни сесии' },
    { content: 'Дома.', name: 'Студентски домови' },
  ];

  test('names the questions that mention it', async () => {
    const { outcome, reply } = await ask('распоред', questions);

    expect(outcome).toBe('not_found');
    expect(reply).toHaveBeenCalledExactlyOnceWith({
      content: 'Прашањето не постои. Можеби барате:\n- Испитни сесии',
      flags: MessageFlags.Ephemeral,
    });
  });

  test.each([
    ['nothing is close', 'xyzxyz', questions, 'not_found'],
    ['it is a number past the end', '9', questions, 'not_found'],
    ['the questions could not be read', 'распоред', null, 'unavailable'],
    ['the question did not load', 'испитни сесии', questions, 'unavailable'],
  ])('names none when %s', async (_, text, available, expected) => {
    const { outcome, reply } = await ask(text, available);

    expect(outcome).toBe(expected);
    expect(reply).toHaveBeenCalledExactlyOnceWith({
      content: commandErrors.faqNotFound,
      flags: MessageFlags.Ephemeral,
    });
  });
});
