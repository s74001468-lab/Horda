import type { KpiDirection, Passport, Reputation } from '../contracts';

/**
 * Счёт исполнителя считается из портфолио с подтверждёнными цифрами при чтении и нигде не хранится.
 * Звёзд и отзывов нет. Проекты, где цель не достигнута, входят в расчёт с нулевой долей: неудачи видны.
 */

/** Надбавка за повторную сделку с тем же заказчиком. Итог не выше 1 */
export const REPEAT_BONUS = 0.05;
/** Счёт показывается после двух проектов у двух разных заказчиков */
export const MIN_PILOTS = 2;
export const MIN_CLIENTS = 2;
export const RELIABLE_MIN_PROJECTS = 5;
export const RELIABLE_MIN_VALUE = 0.8;
/** Прежние проекты, подтверждённые звонком оператора, весят вдвое меньше проектов площадки */
export const ORIGIN_WEIGHT = { platform: 1, before_platform: 0.5 } as const;
/**
 * Сглаживание для подбора: к записям портфолио добавляются два воображаемых средних проекта.
 * Без записей выходит ровно 0.5, с ростом числа проектов оценка приближается к настоящей доле.
 * Так два удачных проекта не обгоняют двадцать, а новый исполнитель не получает ноль.
 */
export const NEUTRAL_REPUTATION = 0.5;
export const PRIOR_PROJECTS = 2;
/** Наставником может быть исполнитель с показанной репутацией не ниже этого значения */
export const MENTOR_MIN_VALUE = 0.8;
/** В подборе пара получает репутацию наставника с понижением */
export const MENTOR_DISCOUNT = 0.8;

export interface KpiResult {
  direction: KpiDirection;
  baseline: number;
  target: number;
  fact: number;
}

/**
 * Доля достижения цели от 0 до 1: (факт − было) / (цель − было).
 * Работает в обе стороны, потому что знак числителя и знаменателя совпадает при движении к цели.
 */
export function kpiAchievement(kpi: KpiResult): number {
  const span = kpi.target - kpi.baseline;
  if (span === 0) {
    const reached = kpi.direction === 'decrease' ? kpi.fact <= kpi.target : kpi.fact >= kpi.target;
    return reached ? 1 : 0;
  }
  const share = (kpi.fact - kpi.baseline) / span;
  return Math.round(Math.max(0, Math.min(1, share)) * 100) / 100;
}

/** Портфолио самого исполнителя. Проект пары записан на начинающего */
export const passportsOf = (performerId: string, passports: Passport[]): Passport[] =>
  passports.filter((passport) => passport.performer_id === performerId);

/** В скольких проектах исполнитель был наставником */
export const mentoredCount = (performerId: string, passports: Passport[]): number =>
  passports.filter((passport) => passport.mentor_id === performerId).length;

export function reputationOf(passports: Passport[]): Reputation {
  const projects = passports.length;
  const clients = new Set(passports.map((passport) => passport.client_id)).size;
  const goalsReached = passports.filter((passport) => passport.outcome === 'full').length;
  const partial = passports.filter((passport) => passport.outcome === 'partial').length;
  const missed = passports.filter((passport) => passport.outcome === 'missed').length;
  const hasRepeat = passports.some((passport) => passport.repeat);

  let value: number | null = null;
  if (projects >= MIN_PILOTS && clients >= MIN_CLIENTS) {
    let weighted = 0;
    let weights = 0;
    for (const passport of passports) {
      const weight = ORIGIN_WEIGHT[passport.origin];
      // Провал входит с нулевой долей, какой бы факт ни был заявлен
      const share = passport.outcome === 'missed' ? 0 : kpiAchievement(passport.kpi);
      weighted += share * weight;
      weights += weight;
    }
    const mean = weights === 0 ? 0 : weighted / weights;
    value = Math.round(Math.min(1, mean + (hasRepeat ? REPEAT_BONUS : 0)) * 100) / 100;
  }

  const level =
    value == null
      ? 'new'
      : projects >= RELIABLE_MIN_PROJECTS && value >= RELIABLE_MIN_VALUE
        ? 'reliable'
        : 'confirmed';

  return { value, projects, goals_reached: goalsReached, partial, missed, clients, has_repeat: hasRepeat, level };
}

/** Оценка для формулы подбора: сглаженная доля достижения цели. Заказчику не показывается */
export function matchingReputation(passports: Passport[]): number {
  let weighted = 0;
  let weights = 0;
  for (const passport of passports) {
    const weight = ORIGIN_WEIGHT[passport.origin];
    weighted += (passport.outcome === 'missed' ? 0 : kpiAchievement(passport.kpi)) * weight;
    weights += weight;
  }
  return Math.round(((weighted + NEUTRAL_REPUTATION * PRIOR_PROJECTS) / (weights + PRIOR_PROJECTS)) * 1000) / 1000;
}

export const canMentor = (reputation: Reputation): boolean =>
  reputation.value != null && reputation.value >= MENTOR_MIN_VALUE;

/** Как репутацию видит заказчик: счёт вместо индекса. Частичные результаты и возвраты названы прямо */
export function reputationLine(reputation: Reputation): string {
  if (reputation.projects === 0) return 'Проектов с подтверждённым результатом пока нет';
  let line = `Проектов: ${reputation.projects}. Цель достигнута: ${reputation.goals_reached}`;
  if (reputation.partial > 0) line += `, частично: ${reputation.partial}`;
  if (reputation.missed > 0) line += `, не достигнута: ${reputation.missed}`;
  return line;
}
