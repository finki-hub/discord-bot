/* eslint-disable import-x/no-unresolved -- the SDK's subpath exports resolve in TypeScript, not in the import plugin */
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
/* eslint-enable import-x/no-unresolved -- only the two SDK imports above */
import { z } from 'zod';

import { logger } from '@/common/logger/index.js';
import { meetingLink, readAt } from '@/common/utils/meetingLink.js';
import { getMcpUrl } from '@/configuration/environment.js';

// A staff member's coming consultations, from FINKI Hub's MCP server, which
// reads them from the public consultations pages. When it does not answer and
// nothing was read before, the card keeps only its link.

const CONSULTATIONS_TIMEOUT_MS = 8_000;
const CONSULTATIONS_TTL_MS = 15 * 60 * 1_000;
const SKOPJE_TIME_ZONE = 'Europe/Skopje';

const SlotSchema = z.object({
  date: z.iso.date(),
  day: z.string().nullish(),
  end: z.string(),
  link: z.unknown().optional().transform(meetingLink),
  location: z.string().nullish(),
  start: z.string(),
});

const StaffSchema = z.object({
  consultations: z
    .object({
      slots: z.array(SlotSchema).nullish(),
      // Set only when the consultations page was down: when the slots were read.
      // eslint-disable-next-line camelcase -- the MCP server's field name
      updated_at: z.unknown().optional().transform(readAt),
    })
    .nullish(),
});

export type Consultation = {
  // DD-MM-YYYY, as the card shows it.
  date: string;
  day: string;
  from: string;
  link?: string;
  room: string;
  to: string;
};

// The coming consultations, and when they were read if the consultations page
// was down.
export type Consultations = {
  readAt?: string;
  slots: Consultation[];
};

type RawSlot = Omit<z.infer<typeof SlotSchema>, 'link'> & {
  link?: string | undefined;
};

// Today in Skopje as YYYY-MM-DD.
const todayInSkopje = () =>
  Temporal.Now.plainDateISO(SKOPJE_TIME_ZONE).toString();

// The slots from today on, by date and time, with back-to-back slots in the
// same room joined into one.
export const toConsultations = (
  slots: readonly RawSlot[],
  today = todayInSkopje(),
): Consultation[] => {
  const sorted = slots
    .filter((slot) => slot.date >= today)
    .toSorted((left, right) => {
      const leftKey = `${left.date} ${left.start}`;
      const rightKey = `${right.date} ${right.start}`;

      if (leftKey === rightKey) {
        return 0;
      }

      return leftKey < rightKey ? -1 : 1;
    })
    .map((slot) => ({
      date: slot.date.split('-').toReversed().join('-'),
      day: slot.day ?? '',
      from: slot.start,
      ...(slot.link !== undefined && { link: slot.link }),
      room: slot.location ?? '',
      to: slot.end,
    }));

  const joined: Consultation[] = [];

  for (const slot of sorted) {
    const previous = joined.at(-1);

    if (
      previous?.date === slot.date &&
      previous.room === slot.room &&
      previous.link === slot.link &&
      previous.to === slot.from
    ) {
      joined[joined.length - 1] = { ...previous, to: slot.to };
    } else {
      joined.push(slot);
    }
  }

  return joined;
};

const readSlots = async (name: string, url: string) => {
  const transport = new StreamableHTTPClientTransport(new URL(url));
  const client = new Client({
    name: 'finki-hub-discord-bot',
    version: '1.0.0',
  });

  try {
    await client.connect(transport, {
      signal: AbortSignal.timeout(CONSULTATIONS_TIMEOUT_MS),
    });
    const result = await client.callTool(
      { arguments: { include: ['consultations'], name }, name: 'get_staff' },
      undefined,
      { signal: AbortSignal.timeout(CONSULTATIONS_TIMEOUT_MS) },
    );
    const content = z
      .array(z.object({ text: z.string().optional(), type: z.string() }))
      .parse(result.content);
    const text = content.find((part) => part.type === 'text')?.text ?? '{}';

    const consultations = StaffSchema.parse(JSON.parse(text)).consultations;

    return consultations?.slots === undefined || consultations.slots === null
      ? null
      : { readAt: consultations.updated_at, slots: consultations.slots };
  } finally {
    await client.close();
  }
};

type Read = { readAt: string | undefined; slots: RawSlot[] };

const cache = new Map<string, Read & { at: number }>();

const toResult = ({ readAt: at, slots }: Read): Consultations => ({
  ...(at !== undefined && { readAt: at }),
  slots: toConsultations(slots),
});

// The coming consultations of a staff member, or null when unknown (the MCP
// server or the consultations page unavailable and nothing read before). An
// empty list means none are scheduled. When a read fails, the last slots read
// are used: past ones drop out.
export const getConsultations = async (
  name: string,
): Promise<Consultations | null> => {
  const cached = cache.get(name);

  if (cached && Date.now() - cached.at < CONSULTATIONS_TTL_MS) {
    return toResult(cached);
  }

  try {
    const read = await readSlots(name, getMcpUrl());

    if (read === null) {
      return cached ? toResult(cached) : null;
    }

    cache.set(name, { ...read, at: Date.now() });

    return toResult(read);
  } catch (error) {
    logger.warn(`Failed reading the consultations of ${name}`, error);
    return cached ? toResult(cached) : null;
  }
};
