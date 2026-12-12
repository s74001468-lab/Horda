/**
 * Проверка ИНН по контрольным цифрам: 10 цифр у компании, 12 у предпринимателя.
 * Это первая ступень проверки заказчика: опечатка или выдуманный номер отсекаются без запросов во внешние реестры.
 * Существование компании проверка не подтверждает: в бою по ИНН подтягиваются ЕГРЮЛ и те же реестры, что у исполнителя.
 */
const W10 = [2, 4, 10, 3, 5, 9, 4, 6, 8];
const W11 = [7, 2, 4, 10, 3, 5, 9, 4, 6, 8];
const W12 = [3, 7, 2, 4, 10, 3, 5, 9, 4, 6, 8];

const control = (digits: number[], weights: number[]) => (weights.reduce((sum, weight, index) => sum + weight * digits[index], 0) % 11) % 10;

export function isValidInn(value: string): boolean {
  if (!/^\d{10}$|^\d{12}$/.test(value) || value.startsWith('00')) return false;
  const digits = [...value].map(Number);
  if (digits.length === 10) return control(digits, W10) === digits[9];
  return control(digits, W11) === digits[10] && control(digits, W12) === digits[11];
}

/** Первый номер в строке, который проходит проверку ИНН. null, если такого нет */
export function findInn(text: string): string | null {
  for (const match of text.matchAll(/(?<!\d)(\d{12}|\d{10})(?!\d)/g)) {
    const value = match[1];
    if (!isValidInn(value)) continue;
    // Мобильный номер без кода страны это тоже десять цифр с девятки, и каждый десятый проходит контрольную цифру.
    // Такой номер считается ИНН, только если перед ним написано ИНН: иначе телефон ушёл бы из-под маски
    const labelled = /инн\s*[:№]?\s*$/i.test(text.slice(0, match.index ?? 0));
    if (value.length === 10 && value.startsWith('9') && !labelled) continue;
    return value;
  }
  return null;
}
