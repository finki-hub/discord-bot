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

// When stale slots were read, as "12.12. во 21:40" in Skopje time, or undefined
// for anything that is not an ISO time with an offset.
export const readAt = (value: unknown): string | undefined => {
  if (typeof value !== 'string') {
    return undefined;
  }

  try {
    const time = Temporal.Instant.from(value)
      .toZonedDateTimeISO(SKOPJE_TIME_ZONE)
      .toPlainDateTime();
    const minutes = String(time.minute).padStart(2, '0');

    return `${String(time.day)}.${String(time.month)}. во ${String(time.hour)}:${minutes}`;
  } catch {
    return undefined;
  }
};
