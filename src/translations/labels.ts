import { localized } from './dictionaries.js';

export const labels = localized((t) => t.labels);

export const formats = localized((t) => t.formats);

// Instead of the chat API's own status for a tool. In Macedonian, as the API's.
export const toolStatusLabels = new Map<string, string>([
  ['recommend_thesis_committee', '👥 Составувам комисија…'],
]);
