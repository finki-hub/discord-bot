import { expect, test, vi } from 'vitest';

import { name as promptName } from '@/modules/chat/commands/context/prompt.js';
import { name as privatePromptName } from '@/modules/chat/commands/context/promptPrivate.js';
import { getListCommandsComponent } from '@/modules/list/components/components.js';

vi.mock('@/common/commands/utils.js', () => ({
  getCommandMention: (command: string) => `/${command}`,
}));

test('/help names the commands of the right-click menu', () => {
  const card = JSON.stringify(getListCommandsComponent(['ask'], 0).toJSON());

  expect(card).toContain(promptName);
  expect(card).toContain(privatePromptName);
});
