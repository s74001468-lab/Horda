import { NextResponse } from 'next/server';
import { z } from 'zod';
import { EDITABLE_FIELDS } from '@/contracts';
import { MIN_BUDGET_RUB, MIN_DEADLINE_WEEKS } from '@/core/brief';
import { seed } from '@/seed';
import { bad } from '@/server/session';
import { FACT_LIMITS, MUST_BE_POSITIVE, applyEdit, cardView, mainSolution } from '@/services/task';
import { getTask, listRequests, putTask } from '@/store';

type Context = { params: Promise<{ id: string }> };

/** ТЗ заморожено, пока оно лежит у исполнителя: отклик и итог считаются по тем числам, которые он видел */
const isFrozen = (taskId: string) => listRequests({ taskId }).some((item) => item.state !== 'declined');

/** ТЗ открывается по случайному id без входа: ссылку пересылают директору, сотруднику и исполнителю */
export async function GET(_request: Request, { params }: Context) {
  const task = getTask((await params).id);
  if (!task) return bad('ТЗ не найдено. Возможно, демо-данные были сброшены', 404);
  return NextResponse.json({ task, view: cardView(task, seed.solutions), hints: seed.hints, frozen: isFrozen(task.id) });
}

const PatchSchema = z.object({
  field: z.enum(EDITABLE_FIELDS),
  value: z.number().nonnegative(),
  who: z.enum(['заказчик', 'сотрудник']).default('заказчик'),
});

/**
 * Правка числа в ТЗ. Расчёт идёт теми же чистыми функциями, версия растёт,
 * тексты пересобираются шаблоном, чтобы в описании не осталось старого числа.
 * После отправки исполнителю числа не правятся: иначе цель и исход посчитаются по ТЗ, которого он не видел.
 */
export async function PATCH(request: Request, { params }: Context) {
  const { id } = await params;
  const body = PatchSchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return bad('Введите число');
  // ТЗ читается после разбора тела: между чтением и записью нет ожиданий, вторая правка не затирает первую
  const task = getTask(id);
  if (!task) return bad('ТЗ не найдено', 404);
  if (isFrozen(id)) return bad('ТЗ уже у исполнителя, числа заморожены. Отзовите заявку, чтобы поправить ТЗ', 409);

  const { field, who } = body.data;
  let { value } = body.data;
  if (value > FACT_LIMITS[field]) return bad('Слишком большое число: проверьте единицы');
  if (MUST_BE_POSITIVE.includes(field) && value <= 0) return bad('Значение должно быть больше нуля');
  if (field === 'budget_rub' && value < MIN_BUDGET_RUB) return bad('Бюджет указывается в рублях: не меньше 10 000');
  if (field === 'deadline_weeks') {
    if (value < MIN_DEADLINE_WEEKS) return bad('Срок указывается в неделях: не короче одной');
    value = Math.round(value);
  }
  if (field === 'kpi_baseline' && mainSolution(task.facts, seed.solutions).kpi.unit === '%' && value > 100) {
    return bad('Показатель в процентах не бывает больше 100');
  }
  const next = putTask(applyEdit(task, field, value, who, seed.solutions));
  return NextResponse.json({ task: next, view: cardView(next, seed.solutions), hints: seed.hints, frozen: false });
}
