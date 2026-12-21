import { hyperlink, userMention } from 'discord.js';

export const botName = 'ФИНКИ Хаб / Дискорд Бот';

export const aboutLinks = [
  { label: 'ФИНКИ Хаб', url: 'https://finki-hub.com' },
  { label: 'GitHub', url: 'https://github.com/finki-hub/discord-bot' },
] as const;

export const aboutMessage = (helpCommand: string, questionsCommand: string) =>
  [
    `Овој Дискорд бот е развиен од ${userMention(
      '198249751001563136',
    )} и ${hyperlink('други контрибутори', 'https://github.com/orgs/finki-hub/people')} за потребите на ФИНКИ Хаб. Кодот е отворен.`,
    `- ${helpCommand}: сите достапни команди\n- ${questionsCommand}: сите достапни прашања`,
    'За прашања, предлози или проблеми, контактирајте нè на Discord или на GitHub.',
  ].join('\n\n');
