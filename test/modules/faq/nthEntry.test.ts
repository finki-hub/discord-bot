import { beforeEach, describe, expect, test, vi } from 'vitest';

import {
  getClosestLink,
  getClosestQuestion,
} from '@/modules/faq/utils/search.js';
import {
  getListLinksComponent,
  getListQuestionsComponent,
} from '@/modules/list/components/components.js';

const { getNthLink, getNthQuestion } = vi.hoisted(() => ({
  getNthLink: vi.fn<(index: number) => Promise<null>>(async () => null),
  getNthQuestion: vi.fn<(index: number) => Promise<null>>(async () => null),
}));

vi.mock('@/modules/faq/utils/api.js', () => ({ getNthLink, getNthQuestion }));

const names = Array.from({ length: 26 }, (_, index) => `Име ${index + 1}`);

describe('an entry asked for by its number', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test('is counted from 1, while the API counts from 0', async () => {
    await getClosestQuestion(1);
    await getClosestLink(3);

    expect(getNthQuestion).toHaveBeenCalledExactlyOnceWith(0);
    expect(getNthLink).toHaveBeenCalledExactlyOnceWith(2);
  });

  test('has that number in the lists, on every page', () => {
    const questions = names.map((name) => ({ name })) as Parameters<
      typeof getListQuestionsComponent
    >[0];
    const links = names.map((name) => ({
      name,
      url: 'https://finki.ukim.mk',
    })) as Parameters<typeof getListLinksComponent>[0];

    expect(
      JSON.stringify(getListQuestionsComponent(questions, 1).toJSON()),
    ).toContain('"26. Име 26"');
    expect(JSON.stringify(getListLinksComponent(links, 0).toJSON())).toContain(
      '1. [Име 1](https://finki.ukim.mk)',
    );
  });
});
