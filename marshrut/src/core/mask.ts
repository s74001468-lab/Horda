/**
 * Маскирование личных данных в свободном тексте. Вызывается до модели и до любой записи.
 * Закрывает почту, телефоны, ники и длинные номера (ИНН, счета, карты). ФИО не распознаёт:
 * под полями ввода стоит просьба не вводить имена, телефоны и реквизиты.
 */

// Почта с латиницей и кириллицей: иван@почта.рф тоже контакт
const EMAIL = /[\p{L}\d._%+-]+@[\p{L}\d.-]+\.\p{L}{2,}/gu;
// Российский номер в любом написании: +7 или 8 могут отсутствовать, код в скобках, разделители пробел, дефис, точка
const PHONE = /(?<![\d\p{L}])(?:(?:\+7|8)[\s\-.(]*)?\(?\d{3}\)?[\s\-.]*\d{3}[\s\-.]*\d{2}[\s\-.]*\d{2}(?!\d)/gu;
// Ник в мессенджере: @ivan_p
const NICK = /(?<![\p{L}\d])@[A-Za-z][A-Za-z0-9_]{4,}/gu;
// Десять и более цифр подряд, между ними допустимы пробел или дефис: ИНН, счёт, карта
const LONG_NUMBER = /\b\d(?:[ -]?\d){9,}\b/g;
// Сумма в рублях длинным числом это не реквизит: бюджет 1 500 000 000 рублей остаётся как есть
const MONEY_AFTER = /^\s*(?:₽|руб|р\.)/i;

export interface Masked {
  text: string;
  /** Сколько фрагментов закрыто: для журнала, сам текст в журнал не пишется */
  hidden: number;
}

export function maskPersonal(input: string): Masked {
  let hidden = 0;
  const replace = (label: string) => () => {
    hidden += 1;
    return label;
  };
  const text = input
    .replace(EMAIL, replace('[почта]'))
    .replace(PHONE, replace('[телефон]'))
    .replace(NICK, replace('[контакт]'))
    .replace(LONG_NUMBER, (match: string, offset: number, whole: string) => {
      if (MONEY_AFTER.test(whole.slice(offset + match.length))) return match;
      hidden += 1;
      return '[номер]';
    });
  return { text, hidden };
}

/** Обрезка ввода по длине: диагностика принимает до 1000 знаков, проба до 3000 */
export const INPUT_LIMITS = { phrase: 1000, sandbox: 3000 } as const;

export const clip = (text: string, limit: number): string => text.trim().slice(0, limit);
