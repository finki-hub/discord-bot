import {
  EmbedBuilder,
  type Message,
  type MessageEditOptions,
} from 'discord.js';

import { CARD_COLOR } from '@/common/components/card.js';
import { logger } from '@/common/logger/index.js';
import { getCourseSiteUrl } from '@/common/utils/coursesSite.js';
import { readAtText } from '@/common/utils/meetingLink.js';
import { allowedMentions } from '@/common/utils/messages.js';
import { errorCategory } from '@/common/utils/safeError.js';
import { courseChannelText } from '@/modules/course/utils/details.js';
import {
  translateCourseName,
  translateCourseText,
} from '@/modules/course/utils/names.js';
import { sessionDisplayName } from '@/modules/session/utils/names.js';
import { fullDate } from '@/translations/commands.js';
import { translateTerm } from '@/translations/dictionaries.js';
import { formats, labels } from '@/translations/labels.js';
import { currentLanguage } from '@/translations/language.js';
import { feeName, feeText } from '@/translations/locales/feeNames.js';

import { type AnswerFacts, answerFacts } from './answerFacts.js';
import {
  type AnnouncementCard,
  type CardContext,
  type ConsultationSlot,
  type Course,
  type Exam,
  examGroups,
  type ExamSession,
  parseWidgets,
  type PaymentCard,
  type PaymentVariant,
  type Person,
  type Room,
  selectAnnouncements,
  selectCourses,
  selectExams,
  selectExamSessions,
  selectPayments,
  selectPeople,
  selectRooms,
} from './cardSelection.js';

const MAX_CARDS = 6;
// Discord allows 6000 characters across a message's embeds.
const MAX_CARD_CHARACTERS = 5_500;
const FIELD_LIMIT = 1_024;
const MAX_SLOTS = 6;

const clip = (value: string, max: number): string =>
  value.length > max ? `${value.slice(0, max - 1)}…` : value;

// Macedonian writes its weekdays in lower case.
const dayName = (day: string) => {
  const name = translateTerm(day);

  return name === day ? day.toLocaleLowerCase('mk') : name;
};

// "**среда 25.11.** 16:00–18:00 · ТМФ 320", as on the /staff card.
const slotLine = ({
  date,
  day,
  ends,
  link,
  place,
  starts,
}: ConsultationSlot) => {
  const dayAndMonth = date
    .split('-')
    .slice(1)
    .map(Number)
    .toReversed()
    .join('.');
  const when = `**${dayName(day)} ${dayAndMonth}.**`;

  return [
    `${when} ${starts}–${ends}`,
    place,
    link === undefined ? undefined : `[${labels.onlineLink}](${link})`,
  ]
    .filter((part) => part !== undefined)
    .join(' · ');
};

// Lines that fit in one field, with "(+N)" for the ones left out.
const fieldLines = (lines: readonly string[], max: number): string => {
  const shown: string[] = [];

  for (const line of lines.slice(0, max)) {
    const left = lines.length - shown.length - 1;
    const more = left > 0 ? `\n(+${left})` : '';
    if ([...shown, line].join('\n').length + more.length > FIELD_LIMIT) {
      break;
    }
    shown.push(line);
  }

  const hidden = lines.length - shown.length;
  return hidden > 0 ? [...shown, `(+${hidden})`].join('\n') : shown.join('\n');
};

const card = () => new EmbedBuilder().setColor(CARD_COLOR);

const addInline = (
  embed: EmbedBuilder,
  name: string,
  value: string | undefined,
) => {
  if (value !== undefined) {
    embed.addFields({ inline: true, name, value });
  }
};

const personCard = (
  { name, readAt, slots, staff }: Person,
  facts: AnswerFacts,
): EmbedBuilder => {
  const embed = card().setTitle(clip(name, 256));
  const role = [staff?.title, staff?.position]
    .filter((text) => text !== undefined)
    .map((text) => translateTerm(text))
    .join(' · ');

  if (role !== '') {
    embed.setDescription(role);
  }
  if (staff?.profile !== undefined) {
    embed.setURL(staff.profile);
  }
  if (staff?.photo !== undefined) {
    embed.setThumbnail(staff.photo);
  }
  if (staff?.office !== undefined) {
    embed.addFields({
      inline: true,
      name: labels.cabinet,
      value: staff.office,
    });
  }
  if (staff?.email !== undefined) {
    embed.addFields({ inline: true, name: labels.email, value: staff.email });
  }
  if (staff?.timetable !== undefined && !facts.hasLink(staff.timetable)) {
    embed.addFields({
      inline: true,
      name: labels.timetable,
      value: `[${labels.classes}](${staff.timetable})`,
    });
  }
  if (slots.length > 0) {
    embed.addFields({
      name: labels.consultations,
      value: fieldLines(slots.map(slotLine), MAX_SLOTS),
    });
  }
  if (readAt !== undefined) {
    embed.setFooter({
      text: `${labels.consultationsStale} ${readAtText(readAt)}.`,
    });
  }

  return embed;
};

const semesterSeason = (semester: number) =>
  semester % 2 === 0 ? labels.summerSemester : labels.winterSemester;

const courseCard = (course: Course, facts: AnswerFacts): EmbedBuilder => {
  const inMacedonian = currentLanguage() === 'mk';
  const name = inMacedonian
    ? course.name
    : (course.nameEn ?? translateCourseName(course.name));
  const otherName = inMacedonian ? course.nameEn : course.name;
  const title =
    course.abbreviation === undefined
      ? name
      : `${name} (${course.abbreviation})`;
  const embed = card()
    .setTitle(clip(title, 256))
    .setURL(getCourseSiteUrl(course.code ?? course.name));
  const inline = (label: string, value: string | undefined) => {
    addInline(embed, label, value);
  };
  const list = (label: string, values: readonly string[] | undefined) => {
    if (values !== undefined && values.length > 0) {
      embed.addFields({
        name: label,
        value: clip(values.join(', '), FIELD_LIMIT),
      });
    }
  };

  if (otherName !== undefined && otherName !== name) {
    embed.setDescription(`*${otherName}*`);
  }

  inline(labels.code, course.code);
  inline(
    labels.semester,
    course.semester === undefined || facts.statesSemester(course.semester)
      ? undefined
      : `${course.semester} (${semesterSeason(course.semester)})`,
  );
  inline(
    labels.credits,
    course.credits === undefined || facts.statesCredits(course.credits)
      ? undefined
      : `${course.credits} ${labels.ects}`,
  );
  inline(labels.accreditation, course.accreditation);

  const channels = (course.discord ?? [])
    .map(({ chat, materials, role }) =>
      courseChannelText({
        chat: chat ?? null,
        materials: materials ?? null,
        role,
      }),
    )
    .filter((text) => text !== null);

  if (channels.length > 0) {
    embed.addFields({
      name: labels.channel,
      value: clip(channels.join('\n'), FIELD_LIMIT),
    });
  }

  if (
    course.recordings !== undefined &&
    !facts.hasLink(course.recordings.url)
  ) {
    const { count, url } = course.recordings;
    const text =
      count === undefined
        ? 'recordings.finki-hub.com'
        : formats.recordings(count);
    embed.addFields({ name: labels.recordings, value: `[${text}](${url})` });
  }

  if (course.prerequisites !== undefined) {
    embed.addFields({
      name: labels.prerequisite,
      value: clip(translateCourseText(course.prerequisites), FIELD_LIMIT),
    });
  }

  list(labels.mandatoryFor, course.mandatory);
  list(labels.electiveFor, course.elective);
  list(labels.professors, course.professors);
  list(labels.assistants, course.assistants);

  return embed;
};

// "2.000,50 ден." or "2,000.50 den.", the same on any ICU build.
export const denars = (amount: number): string => {
  const [whole = '', fraction = '00'] = amount.toFixed(2).split('.', 2);
  const groups: string[] = [];

  for (let end = whole.length; end > 0; end -= 3) {
    groups.unshift(whole.slice(Math.max(0, end - 3), end));
  }

  const decimals =
    fraction === '00' ? '' : `${formats.decimalSeparator}${fraction}`;

  return `${groups.join(formats.groupSeparator)}${decimals} ${labels.denars}`;
};

// The variants the answer talks about come first; two or more others are left to
// the order page.
const shownVariants = ({
  named,
  variants = [],
}: PaymentCard): {
  hidden: number;
  shown: NonNullable<PaymentCard['variants']>;
} => {
  // The order page also has a choice for typing an own amount.
  const priced = variants.filter(({ amount }) => amount !== undefined);
  const all = priced.length > 0 ? priced : variants;
  const meant = all.filter(({ label }) => named.includes(label));
  const others = all.filter(({ label }) => !named.includes(label));

  return meant.length > 0 && others.length > 1
    ? { hidden: others.length, shown: meant }
    : { hidden: 0, shown: [...meant, ...others] };
};

// The fee's names and notes in the server's language. The data has them in
// Macedonian, which the choice of cards needs.
const translatedPayment = (payment: PaymentCard): PaymentCard => {
  const language = currentLanguage();
  const text = (value: string | undefined) =>
    value === undefined ? undefined : feeText(language, value);
  const label = ({ credits, label: name }: PaymentVariant): string =>
    credits === undefined
      ? feeName(language, name)
      : `${feeName(language, name)}, ${formats.prerequisiteCredits(String(credits))}`;
  const { amountNote, named, perItem, title, variants = [], when } = payment;

  return {
    ...payment,
    amountNote: text(amountNote),
    named: variants
      .filter((variant) => named.includes(variant.label))
      .map(label),
    perItem: text(perItem),
    title: feeName(language, title),
    variants: variants.map((variant) => ({
      ...variant,
      label: label(variant),
    })),
    when: text(when),
  };
};

// What a fee costs: one price for all of it, and the lines that explain it.
const paymentPrice = (
  payment: PaymentCard,
): { amount: string | undefined; notes: string[] } => {
  const variants = payment.variants ?? [];
  // One price for the whole fee; variants that differ each show their own.
  const samePrice = variants.every(
    (variant) =>
      variant.amount === undefined || variant.amount === payment.amount,
  );
  // With variants, the price per item comes on top of theirs.
  const extra = variants.length > 0 ? payment.perItem : undefined;
  const amount =
    (extra === undefined ? payment.perItem : undefined) ??
    (!samePrice || payment.amount === undefined
      ? undefined
      : denars(payment.amount));
  const { hidden, shown } = shownVariants(payment);
  const notes = [
    payment.amountNote,
    ...shown.map((variant) =>
      samePrice || variant.amount === undefined
        ? variant.label
        : `${variant.label}: ${denars(variant.amount)}`,
    ),
    extra === undefined ? undefined : `+ ${extra}`,
    hidden === 0 ? undefined : `${labels.morePaymentChoices}: ${hidden}`,
  ].filter((line) => line !== undefined);

  return { amount, notes };
};

const paymentCard = (payment: PaymentCard): EmbedBuilder => {
  const embed = card()
    .setTitle(clip(payment.title, 256))
    .setURL(payment.orderUrl);
  const { amount, notes } = paymentPrice(payment);
  const description = [
    ...(amount === undefined ? [] : [`**${amount}**`]),
    ...notes,
  ];

  // The order link comes after the clipped lines, so it is never cut.
  embed.setDescription(
    `${clip(description.join('\n'), 900)}\n[${labels.fillPaymentOrder}](${payment.orderUrl})`,
  );
  embed.addFields({
    name: labels.payee,
    value: clip(payment.payee, FIELD_LIMIT),
  });
  addInline(embed, labels.budgetAccount, payment.account);
  addInline(embed, labels.revenueCode, payment.revenueCode);
  addInline(embed, labels.programme, payment.programme);
  addInline(embed, labels.purposeCode, payment.purposeCode);
  addInline(embed, labels.paidWhen, payment.when);

  return embed;
};

// "**[ИКСА](…)**: 750 ден. · само во зимски семестар"
const paymentEntry = (payment: PaymentCard): string => {
  const { amount, notes } = paymentPrice(payment);
  const link = `**[${clip(payment.title, 80)}](${payment.orderUrl})**`;
  const first = [
    amount === undefined ? link : `${link}: ${amount}`,
    payment.when,
  ]
    .filter((part) => part !== undefined)
    .join(' · ');

  return notes.length === 0
    ? first
    : `${first}\n${clip(notes.join('\n'), 400)}`;
};

// More fees than this, as the costs of a semester, share one card. The accounts
// and codes are then left to the order pages.
const MAX_PAYMENT_CARDS = 2;

const paymentCards = (found: readonly PaymentCard[]): EmbedBuilder[] => {
  const payments = found.map(translatedPayment);

  return payments.length > MAX_PAYMENT_CARDS
    ? [
        card()
          .setTitle(labels.payments)
          .setDescription(payments.map(paymentEntry).join('\n\n'))
          .setFooter({ text: labels.fillPaymentOrderHint }),
      ]
    : payments.map(paymentCard);
};

// "12:00–15:00 · in 5 days"; Discord keeps the countdown current.
const examTime = ({ date, ends, starts }: Exam): string | undefined => {
  if (starts === undefined) {
    return undefined;
  }

  const { epochMilliseconds } = Temporal.PlainDateTime.from(
    `${date}T${starts}`,
  ).toZonedDateTime('Europe/Skopje');
  const hours = ends === undefined ? starts : `${starts}–${ends}`;

  return `${hours} · <t:${epochMilliseconds / 1_000}:R>`;
};

const examLines = (exam: Exam, showSession: boolean): string => {
  const when = [fullDate(exam.date), examTime(exam)]
    .filter((part) => part !== undefined)
    .join(' · ');
  const where = [exam.rooms, exam.buildings?.join(', ')]
    .filter((part) => part !== undefined && part !== '')
    .join(' · ');

  return [
    `**${translateCourseText(exam.title)}**`,
    when,
    where,
    showSession ? sessionDisplayName(exam.session) : '',
  ]
    .filter((line) => line !== '')
    .join('\n');
};

// All the exams share one card, so a list of them leaves room for others.
const examsCard = (exams: readonly Exam[]): EmbedBuilder => {
  const sessions = new Set(exams.map((exam) => exam.session));
  const [session] = sessions.size === 1 ? sessions : [];
  const groups = examGroups(exams);
  const lines = (listed: readonly Exam[]) =>
    listed.map((exam) => examLines(exam, session === undefined));

  return card()
    .setTitle(labels.exams)
    .setDescription(
      clip(
        [
          ...(session === undefined ? [] : [sessionDisplayName(session)]),
          ...(groups === undefined
            ? lines(exams)
            : [
                `### ${labels.mandatoryExams}`,
                ...lines(groups.mandatory),
                `### ${labels.electiveExams}`,
                ...lines(groups.elective),
              ]),
        ].join('\n\n'),
        4_000,
      ),
    );
};

// The answer already gives the dates, so a card is worth its place only for the
// schedule, once it is published and not already linked.
const examSessionCard = (
  { ends, session, starts, url }: ExamSession,
  facts: AnswerFacts,
): EmbedBuilder[] =>
  url === undefined || facts.hasLink(url)
    ? []
    : [
        card()
          .setTitle(clip(sessionDisplayName(session), 256))
          .setURL(url)
          .setDescription(
            `**${fullDate(starts)} – ${fullDate(ends)}**\n[${labels.examSchedule}](${url})`,
          ),
      ];

const roomCard = (room: Room, facts: AnswerFacts): EmbedBuilder => {
  const embed = card().setTitle(clip(room.name, 256));
  const inline = (name: string, value: string | undefined) => {
    addInline(embed, name, value);
  };

  if (room.directions !== undefined) {
    embed.setDescription(room.directions);
  }
  if (room.booking !== undefined) {
    embed.setURL(room.booking);
  }

  inline(labels.building, room.building);
  inline(labels.floor, room.floor === '0' ? labels.groundFloor : room.floor);
  inline(
    labels.capacity,
    room.capacity === undefined ? undefined : String(room.capacity),
  );
  inline(
    labels.type,
    room.kind === undefined ? undefined : translateTerm(room.kind),
  );
  inline(
    labels.timetable,
    room.timetable === undefined || facts.hasLink(room.timetable)
      ? undefined
      : `[${labels.classes}](${room.timetable})`,
  );

  return embed;
};

const announcementCard = (item: AnnouncementCard): EmbedBuilder => {
  const board = translateTerm(item.board);
  const embed = card()
    .setTitle(clip(item.title, 256))
    .setURL(item.url)
    .setFooter({
      text: `${board.charAt(0).toLocaleUpperCase(formats.locale)}${board.slice(1)}`,
    });

  if (item.excerpt !== undefined) {
    embed.setDescription(clip(item.excerpt, 400));
  }
  if (item.published !== undefined) {
    embed.setTimestamp(
      Temporal.Instant.from(`${item.published}T12:00:00Z`).epochMilliseconds,
    );
  }

  return embed;
};

// The current minute in Skopje as YYYY-MM-DDTHH:MM.
export const skopjeNow = (): string =>
  Temporal.Now.plainDateTimeISO('Europe/Skopje').toString().slice(0, 16);

// The cards for an answer, in the web chat's order, within Discord's limits.
export const answerCards = (
  widgets: readonly unknown[],
  context: CardContext,
): EmbedBuilder[] => {
  const checked = parseWidgets(widgets);
  if (checked.length === 0) {
    return [];
  }

  const facts = answerFacts(context.answer);
  const noFacts = {
    ...facts,
    statesCredits: () => false,
    statesSemester: () => false,
  };
  const courses = selectCourses(checked, context);
  const exams = selectExams(checked, context);
  const cards = [
    // With several courses the answer's numbers may be about another one.
    ...courses.map((course) =>
      courseCard(course, courses.length === 1 ? facts : noFacts),
    ),
    ...selectPeople(checked, context).map((person) =>
      personCard(person, facts),
    ),
    ...paymentCards(selectPayments(checked, context.answer)),
    ...(exams.length > 0 ? [examsCard(exams)] : []),
    ...selectExamSessions(checked, context.answer).flatMap((session) =>
      examSessionCard(session, facts),
    ),
    ...selectRooms(checked, context.answer).map((room) =>
      roomCard(room, facts),
    ),
    ...selectAnnouncements(checked, context.answer).map(announcementCard),
  ];
  const fitting: EmbedBuilder[] = [];
  let characters = 0;

  for (const embed of cards.slice(0, MAX_CARDS)) {
    characters += embed.length;
    if (characters > MAX_CARD_CHARACTERS) {
      break;
    }
    fitting.push(embed);
  }

  return fitting;
};

const MAX_MESSAGE_LENGTH = 2_000;
const MASKED_LINK = /\]\((?<url>https?:\/\/[^\s<>)]+)\)/gu;
const BARE_LINK = /(?<!<)https?:\/\/[^\s<>*)\]]+/gu;
const TRAILING_PUNCTUATION = new Set(['!', '"', "'", ',', '.', ':', ';', '?']);

// A link ends before the punctuation that closes its sentence.
const splitTrailing = (url: string): [string, string] => {
  let end = url.length;
  while (end > 0 && TRAILING_PUNCTUATION.has(url.charAt(end - 1))) {
    end -= 1;
  }
  return [url.slice(0, end), url.slice(end)];
};

// Links in angle brackets get no preview, so the answer can show its cards
// without the link previews it otherwise suppresses.
export const wrapLinks = (text: string): string =>
  text
    .replaceAll(MASKED_LINK, (_match, url: string) => `](<${url}>)`)
    .replaceAll(BARE_LINK, (url) => {
      const [link, trailing] = splitTrailing(url);
      return `<${link}>${trailing}`;
    });

type EditAnswer = (
  message: Message,
  options: MessageEditOptions,
) => Promise<Message>;

// Adds the cards to the answer's last message. Answers are sent with link
// previews suppressed, a flag that hides every embed, so the edit lifts it and
// wraps the links instead. Returns the edited message, whose flags later edits
// must start from, or null when the cards could not go on the answer.
const cardsOnAnswer = async (
  message: Message,
  embeds: EmbedBuilder[],
  edit: EditAnswer | undefined,
): Promise<Message | null> => {
  try {
    // Ephemeral answers cannot be re-fetched; their caller keeps them current.
    const current = edit === undefined ? await message.fetch() : message;
    const content = wrapLinks(current.content);

    if (content.length > MAX_MESSAGE_LENGTH) {
      return null;
    }

    const options = { ...allowedMentions(), content, embeds, flags: [] };
    return await (edit === undefined
      ? current.edit(options)
      : edit(current, options));
  } catch (error) {
    logger.warn(`Failed adding answer cards (${errorCategory(error)})`);
    return null;
  }
};

const sendCards = async (
  embeds: EmbedBuilder[],
  send: (embeds: EmbedBuilder[]) => Promise<Message>,
): Promise<Message[]> => {
  try {
    return [await send(embeds)];
  } catch (error) {
    logger.warn(`Failed sending answer cards (${errorCategory(error)})`);
    return [];
  }
};

// Shows the cards on the answer, or in a message of their own when the answer
// has no room for them. `answer` is the message later edits must use, and
// `cards` any message sent for the cards alone.
export const showCards = async ({
  edit,
  embeds,
  message,
  send,
}: {
  edit?: EditAnswer;
  embeds: EmbedBuilder[];
  message: Message | undefined;
  send: (embeds: EmbedBuilder[]) => Promise<Message>;
}): Promise<{ answer: Message | undefined; cards: Message[] }> => {
  if (message === undefined || embeds.length === 0) {
    return { answer: message, cards: [] };
  }

  const edited = await cardsOnAnswer(message, embeds, edit);

  return edited === null
    ? { answer: message, cards: await sendCards(embeds, send) }
    : { answer: edited, cards: [] };
};
