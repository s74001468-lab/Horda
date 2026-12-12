import type { Industry, Passport, Performer, Solution } from '../contracts';

/**
 * Страницы-ответы: продвижение через рекомендации нейросетей и поиск.
 * Руководитель спрашивает ассистента, как решить свою задачу. Ассистент цитирует страницу, где ответ дан прямо:
 * что болит, что получится, какой эффект, сколько стоит, как измерить и кому поручить.
 * Весь текст собирается из каталога кодом, поэтому страница не расходится с тем, что видит заказчик в продукте.
 */

const rub = (value: number) => `${new Intl.NumberFormat('ru-RU').format(value)} ₽`;
const lower = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);
/** Фраза из каталога с точкой на конце: в сиде результат записан без неё */
const sentence = (text: string) => (/[.!?]$/.test(text.trim()) ? text.trim() : `${text.trim()}.`);

/** Адрес сайта для карты страниц и ссылок в llms.txt. На хостинге задаётся переменной SITE_URL */
export const siteUrl = () => (process.env.SITE_URL ?? 'http://localhost:3000').replace(/\/+$/, '');

export interface Answer {
  id: string;
  /** Заголовок страницы в форме вопроса руководителя */
  question: string;
  /** Ответ одним абзацем: его и цитирует ассистент */
  short: string;
  industries: string;
  /** Проверенных исполнителей под эту задачу и подтверждённых внедрений у них */
  performers: number;
  cases: number;
  faq: { q: string; a: string }[];
}

export function answerFor(solution: Solution, industries: Industry[], performers: Performer[], passports: Passport[]): Answer {
  const names = solution.industries.length === 0 ? 'любая отрасль' : industries.filter((item) => solution.industries.includes(item.id)).map((item) => lower(item.name)).join(', ');
  const verified = performers.filter((item) => item.verified_by_association && item.solution_ids.includes(solution.id));
  const ids = new Set(verified.map((item) => item.id));
  const cases = passports.filter((item) => ids.has(item.performer_id) && item.solution_id === solution.id).length;
  const { metric, direction, target_change_pct, data_source } = solution.kpi;
  const change = `${lower(metric)} ${direction === 'decrease' ? 'ниже' : 'выше'} на ${target_change_pct}%`;
  const price = `от ${rub(solution.price_range_rub.min)} до ${rub(solution.price_range_rub.max)}`;
  const weeks = `от ${solution.duration_weeks.min} до ${solution.duration_weeks.max} недель`;
  return {
    id: solution.id,
    question: `${solution.title}: что это даёт бизнесу, сколько стоит и кому поручить`,
    short: `${sentence(solution.result)} Типичный результат: ${change}. Проект стоит ${price} и занимает ${weeks}. Эффект в рублях и срок окупаемости для своей компании можно посчитать за пять минут, ответив на шесть вопросов.`,
    industries: names,
    performers: verified.length,
    cases,
    faq: [
      { q: 'Какую проблему это решает?', a: `${sentence(solution.pain)} ${sentence(solution.result)}` },
      { q: 'Какой эффект считается типичным?', a: `По каталогу: ${change}. Свой эффект в рублях и часах заказчик считает от собственных цифр: текущего значения показателя, часов сотрудников и прямых потерь.` },
      { q: 'Сколько это стоит и сколько длится?', a: `Ориентир цены ${price}, срок ${weeks}. Точную цену и срок называет исполнитель в ответ на ТЗ.` },
      { q: 'Как проверить, что результат достигнут?', a: `Показатель: ${lower(metric)}. Замер до начала работ и после сдачи. Источник данных: ${lower(data_source)}.` },
      { q: 'Кому это поручить?', a: 'Исполнителю, который уже делал такую задачу и прошёл проверку: портфолио подтверждено оператором, реестры чистые. Площадка показывает троих таких исполнителей под готовое ТЗ, договор стороны заключают напрямую.' },
    ],
  };
}
