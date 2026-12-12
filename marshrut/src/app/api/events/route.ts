import { NextResponse } from 'next/server';
import { z } from 'zod';
import { bad, currentSession, trackEvent } from '@/server/session';

/**
 * События, которые знает только браузер. Шаги воронки, которые пишет сервер (ТЗ готово, ТЗ отправлено исполнителю,
 * получен отклик, результат подтверждён), сюда не принимаются: иначе воронку можно накрутить запросом.
 */
const BodySchema = z.object({
  type: z.enum(['first_number_shown', 'hint_opened', 'card_shared', 'request_submitted', 'curator_requested', 'it_diagnostics_requested', 'extended_requested']),
  industry_id: z.string().max(40).nullable().optional(),
});

export async function POST(request: Request) {
  const body = BodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return bad('Неизвестное событие');
  trackEvent(await currentSession(), body.data.type, body.data.industry_id ?? null);
  return NextResponse.json({ ok: true });
}
