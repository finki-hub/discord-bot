import {
  type BotConfig,
  type BotConfigKeys,
} from '@/modules/admin/schemas/BotConfig.js';
import { DEFAULT_LANGUAGE } from '@/translations/language.js';

export const DEFAULT_CONFIGURATION = {
  channels: undefined,
  crossposting: {
    channels: [],
    enabled: false,
  },
  errorWebhook: undefined,
  feedback: {
    enabled: true,
  },
  language: DEFAULT_LANGUAGE,
  models: {
    embeddings: 'BAAI/bge-m3',
    inference: 'gpt-6-luna',
  },
  roles: undefined,
  ticketing: {
    enabled: false,
    tickets: undefined,
  },
} as const satisfies BotConfig satisfies Record<BotConfigKeys, unknown>;
