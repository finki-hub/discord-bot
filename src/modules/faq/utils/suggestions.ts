import {
  type SearchableEntry,
  suggestOrNearest,
} from '@/common/utils/entrySearch.js';

// What students ask about the most. Discord shows 25 of the questions, and in
// their own order the first ones are about channels and rare courses.
export const COMMON_QUESTIONS: readonly string[] = [
  'Запишување на семестар',
  'Уплата и трошоци при запишување на семестар',
  'Пријавување на испити',
  'Испитни сесии',
  'Академски календар',
  'Студентска служба',
  'Потврди и уверенија',
  'Молби',
  'Пракса',
  'Предуслови',
  'Промена на предмет',
  'Презапишување / повторување',
  'Попусти и ослободување од партиципација',
  'Проблеми со iKnow',
  'Не можам да се најавам на CAS (лозинка)',
  'Промена на студиска програма (смер)',
  'Постапка за дипломирање',
  'Студентски домови',
];

export const suggestQuestions = (
  questions: readonly SearchableEntry[],
  text: string,
) => {
  const suggested = suggestOrNearest(questions, text);

  if (text.trim() !== '') {
    return suggested;
  }

  // One that was renamed or deleted is left out.
  const common = COMMON_QUESTIONS.filter((name) => suggested.includes(name));

  return [...common, ...suggested.filter((name) => !common.includes(name))];
};
