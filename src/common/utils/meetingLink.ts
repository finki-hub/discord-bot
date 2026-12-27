import { formats } from '@/translations/labels.js';

const MEETING_HOSTS = new Set([
  'meet.google.com',
  'teams.live.com',
  'teams.microsoft.com',
  'zoom.us',
]);
const MEETING_HOST_SUFFIXES = ['.finki.ukim.mk', '.zoom.us'];
const MAX_LINK_LENGTH = 1_000;

// An online consultation's link, only on FINKI or a known meeting service.
export const meetingLink = (value: unknown): string | undefined => {
  if (typeof value !== 'string' || value.length > MAX_LINK_LENGTH) {
    return undefined;
  }

  try {
    const url = new URL(value);

    if (url.protocol !== 'https:') {
      return undefined;
    }

    const host = url.hostname.toLowerCase();

    return MEETING_HOSTS.has(host) ||
      MEETING_HOST_SUFFIXES.some((suffix) => host.endsWith(suffix))
      ? url.href
      : undefined;
  } catch {
    return undefined;
  }
};

const SKOPJE_TIME_ZONE = 'Europe/Skopje';

// When stale slots were read, or undefined for anything that is not an ISO time
// with an offset.
export const readAt = (value: unknown): string | undefined => {
  if (typeof value !== 'string') {
    return undefined;
  }

  try {
    return Temporal.Instant.from(value).toString();
  } catch {
    return undefined;
  }
};

// That time in Skopje, as "12.12. во 21:40".
export const readAtText = (instant: string): string => {
  const time =
    Temporal.Instant.from(instant).toZonedDateTimeISO(SKOPJE_TIME_ZONE);
  const minutes = String(time.minute).padStart(2, '0');

  return formats.dateAtTime(
    `${time.day}.${time.month}.`,
    `${time.hour}:${minutes}`,
  );
};
