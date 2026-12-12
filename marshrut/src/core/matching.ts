import type { Match, MatchFactors, Passport, Performer, Reliability } from '../contracts';
import {
  MENTOR_DISCOUNT,
  canMentor,
  matchingReputation,
  passportsOf,
  reputationLine,
  reputationOf,
} from './reputation';

/**
 * Подбор трёх исполнителей. В подбор попадает только тот, кто прошёл две проверки:
 * оператор проверил портфолио, реестры не показали красных флагов.
 * Формула открыта: четыре фактора с весами, объяснение собирает код.
 * Модель в подборе не участвует, поэтому объяснение не может содержать выдуманных проектов.
 * Цен подбор не называет: цену и срок исполнитель пишет в своём предложении.
 */

/** Веса факторов подбора. В сумме 1 */
export const WEIGHTS = { industry: 0.35, stack: 0.25, reputation: 0.3, start: 0.1 } as const;
export const START_WITHIN_DAYS = 7;
export const CANDIDATES = 3;
/** Юрлицо или ИП моложе года проверку надёжности не проходит */
export const MIN_REGISTERED_YEARS = 1;

export interface MatchTask {
  id: string;
  industry_id: string;
  systems: string[];
  solution_ids: string[];
}

const norm = (value: string) => value.trim().toLowerCase();

function mentorOf(performer: Performer, performers: Performer[]): Performer | null {
  if (performer.kind !== 'junior' || !performer.mentor_id) return null;
  return performers.find((p) => p.id === performer.mentor_id && p.kind !== 'junior') ?? null;
}

/** Красные флаги проверки по реестрам. Пустой список: проверка пройдена */
export function reliabilityFlags(reliability: Reliability | null): string[] {
  if (!reliability) return ['Проверка по реестрам не проводилась'];
  const flags: string[] = [];
  if (reliability.registered_years < MIN_REGISTERED_YEARS) flags.push('Юрлицу или ИП меньше года');
  if (reliability.court_cases_as_defendant > 0) flags.push(`Арбитражные дела, где исполнитель ответчик: ${reliability.court_cases_as_defendant}`);
  if (reliability.enforcement_proceedings > 0) flags.push(`Исполнительные производства у приставов: ${reliability.enforcement_proceedings}`);
  if (reliability.in_unfair_suppliers_registry) flags.push('Есть запись в реестре недобросовестных поставщиков');
  if (reliability.bankruptcy) flags.push('Идёт банкротство или ликвидация');
  return flags;
}

export const isReliable = (reliability: Reliability | null): boolean => reliabilityFlags(reliability).length === 0;

/** Что проверка показала, строками для экрана. Показывается только у прошедших проверку */
export function reliabilityLines(reliability: Reliability): string[] {
  const years = Math.floor(reliability.registered_years);
  return [
    `Юрлицо или ИП работает ${years} ${years % 10 === 1 && years % 100 !== 11 ? 'год' : years % 10 >= 2 && years % 10 <= 4 && (years % 100 < 12 || years % 100 > 14) ? 'года' : 'лет'}`,
    'В арбитраже нет дел, где исполнитель ответчик',
    'У приставов нет исполнительных производств',
    'Нет в реестре недобросовестных поставщиков, банкротства нет',
  ];
}

/**
 * Кто попадает в подбор.
 * Студия или специалист: делает главный тип решения задачи, проверен оператором, реестры чистые.
 * Начинающий: только парой, обе проверки проходит наставник, и у наставника счёт не ниже порога.
 */
export function isEligible(task: MatchTask, performer: Performer, performers: Performer[], passports: Passport[]): boolean {
  // Исполнитель обязан делать главный тип решения задачи: запасной тип в подбор не ведёт
  if (!performer.solution_ids.includes(task.solution_ids[0])) return false;
  if (performer.kind !== 'junior') return performer.verified_by_association && isReliable(performer.reliability);
  const mentor = mentorOf(performer, performers);
  if (!mentor || !mentor.verified_by_association || !isReliable(mentor.reliability)) return false;
  // Договор заключает наставник: он обязан сам делать этот тип задачи
  if (!mentor.solution_ids.includes(task.solution_ids[0])) return false;
  return canMentor(reputationOf(passportsOf(mentor.id, passports)));
}

/**
 * Факторы подбора, каждый от 0 до 1.
 * industry: 1 есть подтверждённый результат в отрасли задачи, 0.5 отрасль заявлена в профиле, 0 нет.
 * stack: доля систем заказчика, с которыми исполнитель работал. Системы не названы: 0.5.
 * reputation: сглаженная доля достижения цели по портфолио, без проектов 0.5.
 *   Для пары берётся оценка наставника с понижением.
 * start: 1, если готов начать в течение недели.
 * Для пары отрасль и стек считаются по объединению начинающего и наставника.
 */
export function matchFactors(task: MatchTask, performer: Performer, performers: Performer[], passports: Passport[]): MatchFactors {
  const mentor = mentorOf(performer, performers);
  const team = mentor ? [performer, mentor] : [performer];
  const teamPassports = team.flatMap((member) => passportsOf(member.id, passports));

  const hasIndustryPassport = teamPassports.some((p) => p.industry_id === task.industry_id && p.outcome !== 'missed');
  const declaresIndustry = team.some((member) => member.industries.includes(task.industry_id));
  const industry = hasIndustryPassport ? 1 : declaresIndustry ? 0.5 : 0;

  const teamStack = new Set(team.flatMap((member) => member.stack.map(norm)));
  const stack =
    task.systems.length === 0
      ? 0.5
      : task.systems.filter((system) => teamStack.has(norm(system))).length / task.systems.length;

  const reputation = mentor
    ? matchingReputation(passportsOf(mentor.id, passports)) * MENTOR_DISCOUNT
    : matchingReputation(passportsOf(performer.id, passports));

  const start = performer.can_start_in_days <= START_WITHIN_DAYS ? 1 : 0;

  return { industry, stack: Math.round(stack * 100) / 100, reputation: Math.round(reputation * 100) / 100, start };
}

export function matchScore(factors: MatchFactors): number {
  const total =
    WEIGHTS.industry * factors.industry +
    WEIGHTS.stack * factors.stack +
    WEIGHTS.reputation * factors.reputation +
    WEIGHTS.start * factors.start;
  return Math.round(total * 1000) / 1000;
}

/** Объяснение выбора: шаблон по факторам. Каждое утверждение проверяется по данным */
export function explainTemplate(
  factors: MatchFactors,
  performer: Performer,
  performers: Performer[],
  passports: Passport[],
  task: MatchTask,
): string {
  const mentor = mentorOf(performer, performers);
  const parts: string[] = [];
  if (factors.industry === 1) parts.push('Есть подтверждённый результат в вашей отрасли.');
  else if (factors.industry === 0.5) parts.push('Работает с вашей отраслью, подтверждённых результатов в ней пока нет.');
  else parts.push('В вашей отрасли пока не работал.');

  if (task.systems.length > 0) {
    const known = Math.round(factors.stack * task.systems.length);
    parts.push(`Знает ${known} из ${task.systems.length} ваших систем.`);
  }

  if (mentor) {
    const rep = reputationOf(passportsOf(mentor.id, passports));
    parts.push(
      `Начинающий специалист работает в паре: договор и ответственность несёт ${mentor.name}. ` +
        `Счёт наставника. ${reputationLine(rep)}.`,
    );
  } else {
    const rep = reputationOf(passportsOf(performer.id, passports));
    parts.push(
      rep.value != null
        ? `${reputationLine(rep)}.`
        : 'Портфолио проверил оператор. Счёт результатов появится после двух проектов у двух заказчиков.',
    );
  }

  parts.push(
    performer.can_start_in_days <= START_WITHIN_DAYS
      ? `Готов начать через ${performer.can_start_in_days} дн.`
      : `Сможет начать через ${performer.can_start_in_days} дн.`,
  );
  return parts.join(' ');
}

/**
 * Подбор: три разные компании и, если есть подходящая пара, вариант с начинающим.
 * Наставник пары вошёл в тройку: пара идёт сразу за ним четвёртой карточкой.
 * Наставник в тройку не вошёл: пара занимает третье место.
 * Так заказчик всегда выбирает из трёх разных компаний, а пара не съедает место.
 * Сортировка по оценке, при равенстве по id, чтобы порядок не прыгал.
 */
export function pickCandidates(task: MatchTask, performers: Performer[], passports: Passport[]): Match[] {
  const ranked = performers
    .filter((performer) => isEligible(task, performer, performers, passports))
    .map((performer) => {
      const factors = matchFactors(task, performer, performers, passports);
      return { performer, factors, score: matchScore(factors) };
    })
    .sort((a, b) => b.score - a.score || a.performer.id.localeCompare(b.performer.id));

  const solo = ranked.filter((row) => row.performer.kind !== 'junior').slice(0, CANDIDATES);
  const bestPair = ranked.find((row) => row.performer.kind === 'junior');
  let picked = solo;
  if (bestPair) {
    const mentorAt = solo.findIndex((row) => row.performer.id === bestPair.performer.mentor_id);
    picked =
      mentorAt >= 0
        ? [...solo.slice(0, mentorAt + 1), bestPair, ...solo.slice(mentorAt + 1)]
        : [...solo.slice(0, CANDIDATES - 1), bestPair];
  }

  return picked.map(({ performer, factors, score }) => ({
    task_id: task.id,
    performer_id: performer.id,
    mentor_id: performer.kind === 'junior' ? performer.mentor_id : null,
    score,
    factors,
    explanation: explainTemplate(factors, performer, performers, passports, task),
  }));
}
