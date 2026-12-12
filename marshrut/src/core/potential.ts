import type { DiagnosticFacts, KpiDirection, Potential } from '../contracts';

/**
 * Цена проблемы: во что процесс обходится сейчас. Чистые функции, модель в расчёте не участвует.
 * Числа приходят из быстрых ответов, из цитаты фразы или из допущения, и у каждого записано происхождение.
 * Эффект площадка считает оценкой сверху: что даст достижение цели по показателю. Обещает его исполнитель в предложении.
 */

/** Недель в месяце: 52 недели / 12 месяцев */
export const WEEKS_PER_MONTH = 4.33;
/** Стоимость часа, пока заказчик не вписал свою. Допущение площадки */
export const DEFAULT_HOURLY_COST_RUB = 450;

const roundTo = (value: number, step: number) => Math.round(value / step) * step;
const fmt = (value: number) => new Intl.NumberFormat('ru-RU').format(value);

export type LossInput = Pick<DiagnosticFacts, 'hours_per_week' | 'hourly_cost_rub' | 'error_cost_month_rub'>;

/** Стоимость занятого времени за месяц. null, если часы неизвестны */
export function timeCostPerMonth(input: LossInput): number | null {
  if (input.hours_per_week == null) return null;
  return input.hours_per_week * WEEKS_PER_MONTH * (input.hourly_cost_rub ?? DEFAULT_HOURLY_COST_RUB);
}

/** Цена проблемы в месяц: прямые потери плюс стоимость времени. null, если нет ни одной цифры */
export function lossPerMonth(input: LossInput): number | null {
  const time = timeCostPerMonth(input);
  if (time == null && input.error_cost_month_rub == null) return null;
  return (time ?? 0) + (input.error_cost_month_rub ?? 0);
}

/** Две строки потерь не смешиваются: прямые потери это деньги, время станет деньгами после перестройки работы */
export function estimatePotential(input: LossInput): Potential {
  const time = timeCostPerMonth(input);
  const direct = input.error_cost_month_rub;
  const loss = lossPerMonth(input);
  const assumptions: string[] = [];

  if (input.hours_per_week != null) {
    const hourly = input.hourly_cost_rub ?? DEFAULT_HOURLY_COST_RUB;
    assumptions.push(
      `Стоимость времени: ${fmt(input.hours_per_week)} ч в неделю × ${String(WEEKS_PER_MONTH).replace('.', ',')} недели × ${fmt(hourly)} ₽ за час.`,
    );
    if (input.hourly_cost_rub == null) {
      assumptions.push(`Час взят за ${fmt(DEFAULT_HOURLY_COST_RUB)} ₽: это допущение площадки, впишите свою цифру.`);
    }
  } else {
    assumptions.push('Часы не названы: стоимость времени в расчёт не вошла.');
  }
  assumptions.push(
    direct != null
      ? `Прямые потери: ${fmt(direct)} ₽ в месяц, со слов заказчика.`
      : 'Прямые потери не названы и в расчёт не вошли.',
  );

  return {
    direct_loss_month_rub: direct == null ? null : roundTo(direct, 1000),
    time_cost_month_rub: time == null ? null : roundTo(time, 1000),
    hours_month: input.hours_per_week == null ? null : Math.round(input.hours_per_week * WEEKS_PER_MONTH),
    loss_month_rub: loss == null ? null : roundTo(loss, 1000),
    assumptions,
  };
}

/**
 * Доля улучшения показателя от 0 до 1: насколько цель лучше текущего значения.
 * Пока текущее значение неизвестно, берётся типичное улучшение для этого типа задачи из каталога.
 */
export function improvementShare(baseline: number | null, target: number | null, direction: KpiDirection, changePct: number): number {
  if (baseline != null && target != null && baseline > 0) {
    const share = direction === 'decrease' ? (baseline - target) / baseline : (target - baseline) / baseline;
    return Math.min(1, Math.max(0, share));
  }
  return Math.min(1, Math.max(0, changePct / 100));
}

export interface Effect {
  /** Улучшение показателя в процентах */
  share_pct: number;
  /** Деньгами: часть прямых потерь, которая уходит при достижении цели */
  direct_month_rub: number | null;
  /** Временем: часы в неделю, которые высвобождаются, и их стоимость в месяц */
  hours_week: number | null;
  time_month_rub: number | null;
  /** Итого в месяц. null, если нет ни одной цифры масштаба */
  month_rub: number | null;
}

/**
 * Экономический эффект при достижении цели: руководителю важно, что он получит деньгами и временем, а не только сколько вложит.
 * Допущение простое и названо на экране: потери уходят в той же доле, в какой улучшается показатель.
 * Это оценка сверху. Обязательство берёт исполнитель, когда называет цель в предложении.
 */
export function estimateEffect(input: LossInput, share: number): Effect {
  const time = timeCostPerMonth(input);
  const direct = input.error_cost_month_rub;
  const directEffect = direct == null ? null : roundTo(direct * share, 1000);
  const timeEffect = time == null ? null : roundTo(time * share, 1000);
  const hours = input.hours_per_week == null ? null : input.hours_per_week * share;
  return {
    share_pct: Math.round(share * 100),
    direct_month_rub: directEffect,
    hours_week: hours == null ? null : hours >= 10 ? Math.round(hours) : Math.round(hours * 10) / 10,
    time_month_rub: timeEffect,
    month_rub: directEffect == null && timeEffect == null ? null : (directEffect ?? 0) + (timeEffect ?? 0),
  };
}

/** Окупаемость в месяцах с шагом полмесяца. null, если нет вложений или эффекта */
export function paybackMonths(investRub: number | null, effectMonthRub: number | null): number | null {
  if (investRub == null || effectMonthRub == null || investRub <= 0 || effectMonthRub <= 0) return null;
  return Math.max(0.5, Math.round((investRub / effectMonthRub) * 2) / 2);
}

/**
 * Округление показателя: от десяти до целых, меньше десяти до двух значащих цифр.
 * Цель 13,5 минуты на экране выглядит мнимой точностью, а цель 0,04% не должна превращаться в ноль.
 */
export const roundKpi = (value: number): number =>
  Math.abs(value) >= 10 ? Math.round(value) : Number(value.toPrecision(2));

/** Цель проекта: текущее значение, сдвинутое на процент из каталога */
export function kpiTarget(baseline: number, direction: KpiDirection, changePct: number): number {
  const factor = direction === 'decrease' ? 1 - changePct / 100 : 1 + changePct / 100;
  return roundKpi(baseline * factor);
}
