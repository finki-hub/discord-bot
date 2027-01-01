import { hyperlink, italic, userMention } from 'discord.js';

import { TICKET_REQUEST_MARKERS } from '@/modules/ticket/utils/constants.js';

import { AUTHOR_ID, CONTRIBUTORS_URL } from '../constants.js';

type ContextCommandNames = { prompt: string; promptPrivate: string };

// The bot's own language and the shape of the other ones. The data is in
// Macedonian too, so it needs no `terms`: what the others call the values that
// come with it, by the value in lower case.
// 1, 21 and 31, but not 11.
const SINGULAR = /(?<!1)1$/u;

export const mk = {
  about: {
    botName: 'ФИНКИ Хаб / Дискорд Бот',
    hubName: 'ФИНКИ Хаб',
    message: (helpCommand: string, questionsCommand: string) =>
      [
        `Овој Дискорд бот е развиен од ${userMention(AUTHOR_ID)} и ${hyperlink('други контрибутори', CONTRIBUTORS_URL)} за потребите на ФИНКИ Хаб. Кодот е отворен.`,
        `- ${helpCommand}: сите достапни команди\n- ${questionsCommand}: сите достапни прашања`,
        'За прашања, предлози или проблеми, контактирајте нè на Discord или на GitHub.',
      ].join('\n\n'),
  },
  commandDescriptions: {
    about: 'За Discord ботот',
    anto: 'Преземи случаен Анто цитат',
    ask: 'Постави прашање за ФИНКИ',
    calendar: 'Преземи академски календар',
    'config get': 'Преземи конфигурација',
    'config reload': 'Освежи ги конфигурацијата и податоците',
    'config set': 'Измени конфигурација',
    course: 'Преземи информации за предмет',
    faq: 'Преземи најчесто поставувано прашање',
    forget: 'Избриши ги твоите зачувани разговори со агентот',
    help: 'Преземи листа од сите достапни команди',
    home: 'Преземи линк до изворниот код',
    link: 'Преземи најчесто баран линк',
    links: 'Преземи листа од сите линкови',
    office: 'Преземи локација на кабинет и чиј е',
    prompt: 'Постави прашање, со опција за размислување пред одговор',
    questions: 'Преземи листа од сите прашања',
    room: 'Преземи локација и распоред на просторија',
    session: 'Преземи распоред за испитна сесија или колоквиумска недела',
    staff: 'Преземи информации за професор',
    tickets: 'Испрати порака за креирање тикети',
  },
  commandErrors: {
    agentError:
      'Настана грешка при обработката на прашањето. Обидете се повторно.',
    answerInterrupted:
      '⚠️ Одговорот е прекинат поради грешка и можеби е нецелосен.',
    botMissingPermissions:
      'Ботот нема потребни дозволи за да ја изврши оваа команда. Контактирајте ги администраторите.',
    buttonNoPermission: 'Командата не е ваша.',
    chatHistoryDeleteFailed:
      'Бришењето на разговорите беше неуспешно. Обидете се повторно.',
    commandError:
      'Настана грешка при извршување на командата. Обидете се повторно, или пријавете ја грешката.',
    commandGuildOnly: 'Оваа команда може да се користи само на сервер.',
    commandNoPermission: 'Немате дозвола да ја извршите командата.',
    configurationReloadFailed:
      'Неуспешно освежување на конфигурацијата. Проверете ги логовите за повеќе детали.',
    configurationSavingFailed:
      'Зачувувањето на конфигурацијата беше неуспешно.',
    courseNotFound: 'Предметот не постои.',
    credentialRequired:
      'Овој модел не е достапен во Discord. Изберете бесплатен модел или користете ја веб-апликацијата со сопствен API клуч.',
    dataFetchFailed: 'Преземањето на податоците беше неуспешно.',
    dataReloadFailed:
      'Неуспешно освежување на податоците. Проверете ги логите за повеќе детали.',
    faqNotFound: 'Прашањето не постои.',
    feedbackDisabled: 'Повратните информации не се овозможени.',
    feedbackNotStored:
      'Овој одговор не е зачуван, па не може да се оцени. Можеш да ги оценуваш новите одговори.',
    feedbackUnavailable:
      'Овој одговор сè уште не е зачуван или повеќе не е достапен за оценување. Обиди се повторно подоцна.',
    followUpNotYours:
      'Овие копчиња се за тој што го поставил прашањето. Ако сакаш да прашаш и ти, одговори на пораката.',
    freeQuotaExhausted:
      'Го искористивте вашиот дневен бесплатен лимит. Обидете се повторно по ресетирањето или користете ја веб-апликацијата со сопствен API клуч.',
    freeTierUnavailable:
      'Бесплатниот спонзориран модел моментално не е достапен. Обидете се повторно подоцна.',
    invalidChannel: 'Каналот е невалиден.',
    invalidTicket: 'Тикетот не е валиден.',
    invalidTicketType: 'Дадениот тип на тикетот не е валиден.',
    linkNotFound: 'Линкот не постои.',
    linksFetchFailed: 'Преземањето на линковите беше неуспешно.',
    llmDisabled: 'Јазичниот модел е исклучен.',
    llmNotReady: 'Јазичниот модел не е спремен. Обидете се подоцна.',
    llmTimeout: 'Јазичниот модел не одговори навреме. Обидете се повторно.',
    llmUnavailable: 'Јазичниот модел не е достапен. Обидете се подоцна.',
    messageWithoutText:
      'Пораката нема текст, па ботот не може да одговори на неа.',
    noAnswer:
      'Не успеав да составам одговор. Обидете се да го преформулирате прашањето.',
    noTicketMembers:
      'Не се избрани членови до кои може да се испрати тикетот. Обидете се на друга категорија.',
    noTickets: 'Нема тикети.',
    questionsFetchFailed: 'Преземањето на прашањата беше неуспешно.',
    roomNotFound: 'Просторијата не постои.',
    sessionNotFound: 'Сесијата не постои.',
    sponsoredRequestInProgress:
      'Веќе имате активно бесплатно барање. Почекајте да заврши и обидете се повторно.',
    staffNotFound: 'Професорот не постои.',
    ticketCloseFailed:
      'Тикетот не може да се затвори. Обидете се повторно, или контактирајте ги администраторите.',
    ticketCreationInProgress: 'Вашиот тикет се креира. Почекајте момент.',
    ticketDescriptionRequired:
      'Описот на тикетот не може да биде празен. Обидете се повторно.',
    ticketingDisabled: 'Тикетите не се овозможени.',
    ticketNameTooLong:
      'Името на овој тип тикет е предолго. Известете администратор.',
    ticketTitleRequired:
      'Насловот на тикетот не може да биде празен. Обидете се повторно.',
    unknownChatError:
      'Настана грешка при испраќање на промптот. Обидете се повторно.',
  },
  commandErrorTexts: {
    freeQuotaExhaustedUntil: (reset: string) =>
      `Го искористивте вашиот дневен бесплатен лимит. Лимитот се ресетира на ${reset} UTC. Почекајте или користете ја веб-апликацијата со сопствен API клуч.`,
    invalidConfiguration: 'Дадената конфигурација не е валидна:',
    nearest: 'Можеби барате:',
  },
  commandGroupDescriptions: {
    config: 'Конфигурација',
  },
  commandResponseFunctions: {
    chatHistoryDeleted: (conversations: number, feedback: number) =>
      `Избришани се твоите зачувани разговори (${conversations}) и оценки на одговори (${feedback}).`,

    commandFor: (userId: string): string => italic(`за ${userMention(userId)}`),

    followUpAsked: (userId: string, question: string) =>
      `-# ${userMention(userId)}: ${question}`,
  },
  commandResponses: {
    chatConversationLost:
      'Овој разговор повеќе не може да продолжи. Постави го прашањето повторно со `/ask`.',
    chatHistoryDeleteConfirm:
      'Ќе се избришат сите твои зачувани разговори со ботот на Discord и оценките на одговорите. Ова не може да се врати.',
    chatHistoryDeleting: 'Разговорите се бришат...',
    chatReplyHint: 'Имаш уште прашања? Одговори на поракава.',
    chatStorageNotice:
      'Разговорите се зачувуваат за подобрување на ботот. Можеш да ги избришеш со /forget.',
    configurationReloaded: 'Конфигурацијата и податоците се освежени.',
    configurationReloading: 'Се освежуваат конфигурацијата и податоците...',
    feedbackReasonSaved: 'Причината е зачувана. Ви благодариме!',
    feedbackRecorded: 'Ви благодариме на повратната информација!',
    feedbackRecordedAskReason:
      'Ви благодариме на повратната информација! Ако сакате, наведете што не беше во ред.',
    home: 'https://github.com/finki-hub/discord-bot',
    ticketClosed: 'Тикетот е затворен.',
    ticketMessageSent: 'Пораката за тикети е испратена.',
  },
  componentMessageFunctions: {
    // The names are the ones the reader's menu shows, in the language of their
    // Discord client.
    allCommands: ({ prompt, promptPrivate }: ContextCommandNames) =>
      [
        'Ова се сите достапни команди за вас. Командите може да ги повикате во овој сервер, или во приватна порака.',
        `За одговор на нечија порака, притиснете со десен клик на неа (на телефон, задржете ја) и изберете **Apps** → **${prompt}**, или **${promptPrivate}** ако сакате само вие да го видите одговорот.`,
      ].join('\n\n'),
    allLinks: (command: string) =>
      `Ова се сите достапни линкови. Истите можете да ги добиете посебно со ${command}.`,
    allQuestions: (command: string) =>
      `Ова се сите достапни прашања. Користете ${command} за да ги добиете одговорите.`,
  },
  contextCommandNames: {
    prompt: 'Одговори со ФИНКИ Хаб',
    promptPrivate: 'Одговори ми приватно',
  },
  feedbackReasonComponents: {
    button: 'Наведи причина',
    commentLabel: 'Коментар (по избор)',
    reasonLabel: 'Причина',
    reasons: {
      incomplete: 'Нецелосно',
      // eslint-disable-next-line camelcase -- keys are the API's reason values
      off_topic: 'Не одговара на прашањето',
      other: 'Друго',
      outdated: 'Застарено',
      wrong: 'Неточно',
    },
    title: 'Што не беше во ред?',
  },
  formats: {
    dateAtTime: (date: string, time: string) => `${date} во ${time}`,
    decimalSeparator: ',',
    groupSeparator: '.',
    locale: 'mk-MK',
    prerequisiteCredits: (credits: string) =>
      `${credits} ${SINGULAR.test(credits) ? 'кредит' : 'кредити'}`,
    recordings: (count: number) => `${count} снимки`,
  },
  labels: {
    academicCalendar: 'Академски календар',
    accreditation: 'Акредитација',
    activatesOn: 'Се активира на',
    active: 'Активен',
    assistants: 'Асистенти',
    budgetAccount: 'Сметка на корисникот',
    building: 'Зграда',
    cabinet: 'Кабинет',
    capacity: 'Капацитет',
    channel: 'Канал',
    classes: 'Часови',
    close: 'Затвори',
    code: 'Код',
    commands: 'Команди',
    consultations: 'Консултации',
    consultationsStale:
      'Страницата за консултации не е достапна. Термините се прочитани на',
    courses: 'Предмети',
    credits: 'Кредити',
    cycle: 'Циклус',
    deactivated: 'Деактивиран',
    deleteChats: 'Избриши ги разговорите',
    denars: 'ден.',
    downloadSchedule: 'Преземи распоред',
    ects: 'ЕКТС',
    electiveExams: 'Изборни',
    electiveFor: 'Изборен на',
    email: 'Електронска пошта',
    enrolledStudents: 'Запишани студенти',
    exams: 'Испити',
    examSchedule: 'Распоред на испитите',
    examSessionSchedule: 'Распоред за испитна сесија.',
    fillPaymentOrder: 'Пополни уплатница',
    fillPaymentOrderHint: 'Името на уплатата ја отвора нејзината уплатница.',
    firstCycle: 'Прв (додипломски студии)',
    floor: 'Кат',
    groundFloor: 'Приземје',
    lastDayToday: 'последен ден денес',
    lastExam: 'последен рок',
    // The enrolment lists only the latest years of a long history.
    latestYears: 'Прикажани се последните години.',
    level: 'Ниво',
    links: 'Линкови',
    mandatoryExams: 'Задолжителни',
    mandatoryFor: 'Задолжителен на',
    midtermSchedule: 'Распоред за колоквиумска недела.',
    morePaymentChoices: 'Други можности на уплатницата',
    mrbs: 'MRBS',
    name: 'Име',
    next: 'Следно',
    noConsultations: 'Нема закажани консултации во наредната недела.',
    noEvents: 'Нема настани.',
    none: 'Нема',
    noStaffData: 'Нема податоци за кадарот.',
    notAvailable: 'Недостапен',
    now: 'Во тек',
    onlineLink: 'Онлајн линк',
    open: 'Отвори',
    openOnSite: 'Отвори на сајтот',
    paidWhen: 'Се плаќа',
    passableUntil: 'може да се полага до',
    payee: 'Примач',
    payments: 'Уплати',
    prerequisite: 'Предуслов',
    prerequisiteFor: 'Предуслов за',
    professors: 'Професори',
    profile: 'Профил',
    programme: 'Програма',
    purposeCode: 'Шифра на цел',
    questions: 'Прашања',
    recordings: 'Снимки',
    retired: 'Неактивен',
    retiredPlural: 'Неактивни',
    revenueCode: 'Приходна шифра',
    role: 'Улога',
    seats: 'места',
    secondCycle: 'Втор (магистерски студии)',
    semester: 'Семестар',
    semesterShort: 'сем.',
    staff: 'Кадар',
    status: 'Статус',
    subjectPage: 'Предметна програма',
    summerSemester: 'летен',
    thirdCycle: 'Трет (докторски студии)',
    timetable: 'Распоред',
    type: 'Тип',
    undergraduateStudies: 'Додипломски студии',
    unknown: '?',
    until: 'до',
    whatToEnrol: 'Што можам да запишам?',
    wholeCalendar: 'Цел календар',
    winterSemester: 'зимски',
  },
  optionDescriptions: {
    channel: 'Канал во кој да се испрати пораката',
    configKey: 'Клуч на конфигурација',
    configValue: 'Вредност на конфигурација',
    course: 'Предмет',
    link: 'Линк',
    private: 'Прикажи го одговорот само тебе',
    professor: 'Професор',
    question: 'Прашање',
    reasoning: 'Овозможи размислување пред одговор (ако моделот поддржува)',
    room: 'Просторија',
    session: 'Сесија',
    user: 'Корисник кој ќе биде спомнат во одговорот',
  },
  paginationStringFunctions: {
    footer: ({
      label,
      page,
      pages,
      total,
    }: {
      label: string;
      page: number;
      pages: number;
      total: number;
    }) => `Страна: ${page} / ${pages}  •  ${label}: ${total}`,
    noEntries: (label: string) => `Нема ${label.toLowerCase()}.`,
  },
  prerequisiteWords: {
    and: 'и',
    or: 'или',
  },
  terms: {} as Record<string, string>,
  ticketCreateComponents: {
    descriptionLabel: 'Опис на прашањето или проблемот',
    placeholder:
      'Напишете што повеќе детали за да можат надлежните да помогнат.',
    title: 'Нов тикет',
    titleLabel: 'Наслов на тикетот',
    titlePlaceholder: 'Напишете краток наслов',
  },
  ticketMessageFunctions: {
    ticketClosedBy: (userId: string) =>
      `Тикетот беше затворен од ${userMention(userId)}.`,
    ticketExisting: (ticketLink: string) =>
      `Веќе имате активен тикет од овој тип: ${ticketLink}`,
    ticketInactivityWarning: (days: number) =>
      `⚠️ Овој тикет ќе биде автоматски затворен за ${days} ${days === 1 ? 'ден' : 'дена'} доколку нема нови пораки.`,
    ticketLink: (ticketLink: string) => `Креиран е Вашиот тикет: ${ticketLink}`,
    ticketRequestHeader: (userId: string, roles: string) =>
      `${TICKET_REQUEST_MARKERS.mk} ${userMention(userId)} до ${roles}`,
    ticketSendMessage: (ticketList: string) =>
      `# Тикети\nДоколку имате некакво прашање, проблем, предлог, поплака или слично, може да испратите **приватен** тикет до надлежните луѓе. Изберете го типот на тикетот и напишете го Вашето образложение. Ќе добиете одговор во најбрз можен рок.\n\nМожете да испратите тикет до:\n${ticketList}`,
    ticketStarted: (roles: string) => `${roles} Креиран е тикет до Вас.`,
  },
  ticketMessages: {
    ticketCloseConfirm: 'Дали сте сигурни дека сакате да го затворите тикетот?',
    ticketClosedInactivity: 'Тикетот беше затворен поради неактивност.',
    ticketReminderLastActivity: 'Последна активност',
    ticketRequestHint:
      '-# Ќе добиете одговор во најбрз можен рок, а дополнителни детали може да напишете овде.',
  },
};
