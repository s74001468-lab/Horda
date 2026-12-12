import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { DiagnosticFactsSchema } from '@/contracts';
import { maskPersonal } from '@/core/mask';
import { seed } from '@/seed';
import { bad, currentSession, takeModelSlot, trackEvent } from '@/server/session';
import { writeTaskText } from '@/services/diagnostic';
import { buildTaskCard, cardView, plainTaskText, sanitizeFacts } from '@/services/task';
import { putTask } from '@/store';

const BodySchema = z.object({
  facts: DiagnosticFactsSchema,
  industry_id: z.string(),
  company_label: z.string().max(80).nullable().optional(),
  disabled: z.array(z.string()).max(2).optional(),
});

/**
 * Создаёт ТЗ из фактов. Факты пришли из браузера, поэтому сервер их чистит:
 * тексты режет и маскирует, числа держит в границах, системы и типы решений берёт только из каталога.
 * Числа пересчитываются на сервере. Второй вызов модели в пути: заголовок и описание.
 * Модель недоступна или лимит исчерпан: тексты из шаблона, числа те же.
 */
export async function POST(request: Request) {
  const body = BodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return bad('Неверные данные задачи');
  const facts = sanitizeFacts(body.data.facts, seed.solutions);
  if (!facts) return bad('Такого типа решения нет в каталоге');
  const { industry_id } = body.data;
  if (!seed.industries.some((item) => item.id === industry_id)) return bad('Такой отрасли нет в справочнике');
  const solution = seed.solutions.find((item) => item.id === facts.solution_ids[0]);
  if (!solution) return bad('Такого типа решения нет в каталоге');

  const session = await currentSession();
  const ctx = {
    id: randomUUID(),
    session_id: session.id,
    role: session.role ?? 'operations',
    industry_id,
    channel: session.channel,
    company_label: body.data.company_label ? maskPersonal(body.data.company_label).text : null,
  };
  const draft = buildTaskCard(facts, plainTaskText(facts, solution), 'template', seed.solutions, ctx);

  // Предыдущий запрос сессии ещё идёт или лимит исчерпан: модель не вызываем, тексты остаются из шаблона
  const slot = takeModelSlot(session.id);
  let calls = 0;
  try {
    const text = await writeTaskText(facts, solution, cardView(draft, seed.solutions), ctx.role, {
      providers: slot?.allowModel ? undefined : [],
      disabled: body.data.disabled,
    });
    calls = text.attempts;
    const task = putTask({
      ...draft,
      title: text.text.title,
      summary: text.text.summary,
      kpi_wording: text.text.kpi_wording,
      text_by: text.provider,
    });
    trackEvent(session, 'card_ready', industry_id);
    return NextResponse.json({ task, view: cardView(task, seed.solutions) });
  } finally {
    slot?.release(calls);
  }
}
