import { codeBlock, italic, unorderedList, userMention } from 'discord.js';

export const commandDescriptions = {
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
};

// The entries of a message's right-click menu, under Apps.
export const contextCommandNames = {
  prompt: 'Одговори со ФИНКИ Хаб',
  promptPrivate: 'Одговори ми приватно',
};

export const optionDescriptions = {
  user: 'Корисник кој ќе биде спомнат во одговорот',
};

const chatStorageNotice =
  'Разговорите се зачувуваат за подобрување на ботот. Можеш да ги избришеш со /forget.';

export const commandResponses = {
  chatConversationLost:
    'Овој разговор повеќе не може да продолжи. Постави го прашањето повторно со `/ask`.',
  chatHistoryDeleteConfirm:
    'Ќе се избришат сите твои зачувани разговори со ботот на Discord и оценките на одговорите. Ова не може да се врати.',
  chatHistoryDeleting: 'Разговорите се бришат...',
  chatReplyHint: 'Имаш уште прашања? Одговори на поракава.',
  chatStorageNotice,
  configurationReloaded: 'Конфигурацијата и податоците се освежени.',
  configurationReloading: 'Се освежуваат конфигурацијата и податоците...',
  feedbackReasonSaved: 'Причината е зачувана. Ви благодариме!',
  feedbackRecorded: 'Ви благодариме на повратната информација!',
  feedbackRecordedAskReason:
    'Ви благодариме на повратната информација! Ако сакате, наведете што не беше во ред.',
  home: 'https://github.com/finki-hub/discord-bot',
  ticketClosed: 'Тикетот е затворен.',
  ticketMessageSent: 'Пораката за тикети е испратена.',
};

// "18.01.2027"
export const fullDate = (isoDate: string): string =>
  isoDate.split('-').toReversed().join('.');

export const commandResponseFunctions = {
  chatHistoryDeleted: (conversations: number, feedback: number) =>
    `Избришани се твоите зачувани разговори (${conversations}) и оценки на одговори (${feedback}).`,

  commandFor: (userId: string) => italic(`за ${userMention(userId)}`),

  followUpAsked: (userId: string, question: string) =>
    `${userMention(userId)} прашува:\n> ${question}`,
};

export const commandErrors = {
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
  configurationSavingFailed: 'Зачувувањето на конфигурацијата беше неуспешно.',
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
};

export const commandErrorFunctions = {
  freeQuotaExhausted: (resetsAt?: string) => {
    if (resetsAt === undefined) {
      return commandErrors.freeQuotaExhausted;
    }

    let resetInstant: Temporal.Instant;
    try {
      resetInstant = Temporal.Instant.from(resetsAt);
    } catch {
      return commandErrors.freeQuotaExhausted;
    }

    const localizedReset = resetInstant.toLocaleString('mk-MK', {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: 'UTC',
    });

    return `Го искористивте вашиот дневен бесплатен лимит. Лимитот се ресетира на ${localizedReset} UTC. Почекајте или користете ја веб-апликацијата со сопствен API клуч.`;
  },

  invalidConfiguration: (error: unknown) =>
    // @ts-expect-error error is unknown
    `Дадената конфигурација не е валидна: ${codeBlock('json', error)}`,

  // The nearest entries to what was not found, if any.
  withNearest: (error: string, nearest: string[]) =>
    nearest.length === 0
      ? error
      : `${error} Можеби барате:\n${unorderedList(nearest)}`,
};
