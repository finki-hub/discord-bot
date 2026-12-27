import { localized } from './dictionaries.js';

export const about = localized((t) => t.about);

export const aboutLinks = () => [
  { label: about.hubName, url: 'https://finki-hub.com' },
  { label: 'GitHub', url: 'https://github.com/finki-hub/discord-bot' },
];
