// The fees' names in the site's other languages, by the Macedonian name the data
// uses. The same words as on payments.finki-hub.com.

import type { Language } from '@/translations/language.js';

type Translations = Readonly<Record<Exclude<Language, 'mk'>, string>>;

// What the data says about when and how much, always in these words.
const FEE_TEXTS: Readonly<Record<string, Translations>> = {
  'Број на испити': {
    en: 'number of exams',
    sq: 'numri i provimeve',
    tr: 'sınav sayısı',
  },
  'Број на признаени испити': {
    en: 'number of recognised exams',
    sq: 'numri i provimeve të njohura',
    tr: 'tanınan sınav sayısı',
  },
  'само во зимски семестар': {
    en: 'winter semester only',
    sq: 'vetëm në semestrin dimëror',
    tr: 'yalnızca güz yarıyılında',
  },
  'секој семестар': {
    en: 'every semester',
    sq: 'çdo semestër',
    tr: 'her yarıyıl',
  },
  'Се пресметува од бројот на кредити. Може да го внесете и рачно.': {
    en: 'Worked out from your credits. You can also type it in.',
    sq: 'Llogaritet nga kreditet e tua. Mund ta shkruash edhe vetë.',
    tr: 'Kredilerine göre hesaplanır. Kendin de yazabilirsin.',
  },
};

const FEE_NAMES: Readonly<Record<string, Translations>> = {
  'Административна такса': {
    en: 'Administrative fee (revenue stamp)',
    sq: 'Taksë administrative (pullë takse)',
    tr: 'İdari harç (harç pulu)',
  },
  'Административно запишување семестар': {
    en: 'Administrative semester enrolment',
    sq: 'Regjistrim administrativ i semestrit',
    tr: 'İdari dönem kaydı',
  },
  'Внесете сами': {
    en: 'Enter it yourself',
    sq: 'Shkruaje vetë',
    tr: 'Kendin gir',
  },
  'Двогодишни магистерски студии': {
    en: "Two-year master's studies",
    sq: 'Studime dyvjeçare të masterit',
    tr: 'İki yıllık yüksek lisans',
  },
  'Документи по дипломирање': {
    en: 'Graduation documents',
    sq: 'Dokumentet pas diplomimit',
    tr: 'Mezuniyet belgeleri',
  },
  'Државна квота': {
    en: 'State quota',
    sq: 'Kuota shtetërore',
    tr: 'Devlet kontenjanı',
  },
  'Друга уплата кон ФИНКИ': {
    en: 'Other payment to FINKI',
    sq: 'Pagesë tjetër për FINKI-n',
    tr: "FINKI'ye diğer ödeme",
  },
  'Дупликат индекс': {
    en: 'Duplicate record book',
    sq: 'Dublikatë e indeksit',
    tr: 'Kopya karne',
  },
  'Е-УКИМ': { en: 'E-UKIM', sq: 'E-UKIM', tr: 'E-UKIM' },
  'Едногодишни магистерски студии': {
    en: "One-year master's studies",
    sq: 'Studime njëvjeçare të masterit',
    tr: 'Bir yıllık yüksek lisans',
  },
  'Електронско запишување и заверување на семестар': {
    en: 'Electronic semester enrolment and certification',
    sq: 'Regjistrimi dhe vërtetimi elektronik i semestrit',
    tr: 'Elektronik dönem kaydı ve onayı',
  },
  'Задоцнето запишување': {
    en: 'Late enrolment',
    sq: 'Regjistrim i vonuar',
    tr: 'Geç kayıt',
  },
  'Задоцнето запишување или плаќање на семестар': {
    en: 'Late semester enrolment or payment',
    sq: 'Regjistrim ose pagesë e vonuar e semestrit',
    tr: 'Geç dönem kaydı veya ödemesi',
  },
  'Задоцнето плаќање на семестарот': {
    en: 'Late payment of the semester',
    sq: 'Pagesë e vonuar e semestrit',
    tr: 'Dönemin geç ödenmesi',
  },
  'Задоцнето пријавување испит': {
    en: 'Late exam registration',
    sq: 'Paraqitje e vonuar e provimit',
    tr: 'Geç sınav kaydı',
  },
  ИКСА: { en: 'IKSA', sq: 'IKSA', tr: 'IKSA' },
  Индекс: {
    en: 'Student record book (index)',
    sq: 'Indeksi',
    tr: 'Öğrenci karnesi (indeks)',
  },
  'Индекс-продолжение': {
    en: 'Extension book',
    sq: 'Indeks vazhdim',
    tr: 'Devam karnesi',
  },
  Испишување: {
    en: 'Withdrawal from studies',
    sq: 'Çregjistrim nga studimet',
    tr: 'Kayıt sildirme',
  },
  'Комисиско полагање испит': {
    en: 'Exam before a committee',
    sq: 'Provim para komisionit',
    tr: 'Komisyon önünde sınav',
  },
  Кофинансирање: {
    en: 'Co-financing',
    sq: 'Bashkëfinancim',
    tr: 'Eş finansman',
  },
  Мирување: { en: 'Freezing', sq: 'Pezullim', tr: 'Dondurma' },
  'Мирување на студиите': {
    en: 'Freezing studies',
    sq: 'Pezullimi i studimeve',
    tr: 'Kayıt dondurma',
  },
  'Од иста акредитација': {
    en: 'Within the same accreditation',
    sq: 'Brenda të njëjtit akreditim',
    tr: 'Aynı akreditasyon içinde',
  },
  'Од понова акредитација': {
    en: 'To a newer accreditation',
    sq: 'Në akreditim më të ri',
    tr: 'Daha yeni akreditasyona',
  },
  Партиципација: { en: 'Participation', sq: 'Participimi', tr: 'Katkı payı' },
  'Поништување или повторување испит': {
    en: 'Exam annulment or retake',
    sq: 'Anulim ose përsëritje e provimit',
    tr: 'Sınav iptali veya tekrarı',
  },
  'Продолжување по мирување': {
    en: 'Resuming after a freeze',
    sq: 'Vazhdim pas pezullimit',
    tr: 'Dondurmadan sonra devam',
  },
  'Промена на изборен предмет': {
    en: 'Change of an elective course',
    sq: 'Ndryshim i lëndës zgjedhore',
    tr: 'Seçmeli ders değişikliği',
  },
  'Промена на лично име во документ': {
    en: 'Name change on a document',
    sq: 'Ndryshim i emrit në dokument',
    tr: 'Belgede ad değişikliği',
  },
  'Промена на студиска програма': {
    en: 'Change of study programme',
    sq: 'Ndryshim i programit të studimit',
    tr: 'Program değişikliği',
  },
  'Промена на тема на дипломска работа': {
    en: 'Change of thesis topic',
    sq: 'Ndryshim i temës së diplomës',
    tr: 'Bitirme tezi konusu değişikliği',
  },
  'Специфики на студиска програма': {
    en: 'Study programme specifics',
    sq: 'Specifikat e programit të studimit',
    tr: 'Öğretim programı özel giderleri',
  },
  'Стручни студии за програмирање': {
    en: 'Professional studies in programming',
    sq: 'Studime profesionale për programim',
    tr: 'Programlama meslek programı',
  },
};

// Other words answers use for a fee.
const ALSO_CALLED: Readonly<Record<string, readonly string[]>> = {
  'Задоцнето пријавување испит': [
    'Geç sınav kayıt',
    'Regjistrim i vonuar i provimit',
  ],
  Индекс: ['Index', 'Indeks'],
  Партиципација: ['Tuition'],
};

const IN_BRACKETS = / \([^)]*\)$/u;
const DENARS = / ден\.$/u;

const TRANSLATED = ['en', 'sq', 'tr'] as const;

// A variant may carry its fee's name: "Партиципација: Двогодишни магистерски
// студии".
export const feeName = (language: Language, name: string): string =>
  language === 'mk'
    ? name
    : name
        .split(': ')
        .map((part) => FEE_NAMES[part]?.[language] ?? part)
        .join(': ');

// Every name an answer may use for the fee, the Macedonian one first. What a
// name adds in brackets is only for reading.
export const feeNames = (name: string): string[] => [
  ...new Set([
    name,
    ...TRANSLATED.map((language) =>
      feeName(language, name).replace(IN_BRACKETS, ''),
    ),
    ...(ALSO_CALLED[name] ?? []),
  ]),
];

// The price of one item, as in "200 ден. × Број на признаени испити", or any
// other text about the fee.
export const feeText = (language: Language, text: string): string =>
  language === 'mk'
    ? text
    : text
        .split(' × ')
        .map(
          (part, index) =>
            FEE_TEXTS[part]?.[language] ??
            (index === 0 ? part.replace(DENARS, ' den.') : part),
        )
        .join(' × ');
