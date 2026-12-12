import { NextResponse } from 'next/server';
import { z } from 'zod';
import { INPUT_LIMITS } from '@/core/mask';
import { seed } from '@/seed';
import { bad, currentSession, takeModelSlot, trackEvent } from '@/server/session';
import { parsePhrase } from '@/services/diagnostic';
import { mainSolution } from '@/services/task';

const BodySchema = z.object({
  phrase: z.string().min(1).max(INPUT_LIMITS.phrase * 2),
  industry_id: z.string().nullable().optional(),
  /** Провайдеры, выключенные для этого вызова: переключатель отказа из блока под капотом */
  disabled: z.array(z.string()).max(2).optional(),
});

/**
 * Первый вызов модели в пути: разбор свободной фразы.
 * Возвращает факты с происхождением и тип решения целиком: дальше вопросы ведёт браузер без запросов к серверу.
 * Дневной лимит сессии исчерпан: фраза разбирается по словарю, экран честно это пишет.
 */
export async function POST(request: Request) {
  const body = BodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return bad('Опишите проблему одной-двумя фразами');
  const session = await currentSession();
  const slot = takeModelSlot(session.id);
  if (!slot) return bad('Предыдущий запрос ещё выполняется. Подождите несколько секунд и повторите', 429);

  let calls = 0;
  try {
    const industry = seed.industries.find((item) => item.id === body.data.industry_id) ?? null;
    trackEvent(session, 'diagnostic_started', industry?.id ?? null);
    const result = await parsePhrase(
      { phrase: body.data.phrase, role: session.role ?? 'operations', industry },
      seed.solutions,
      { disabled: body.data.disabled, providers: slot.allowModel ? undefined : [] },
    );
    calls = result.attempts;
    return NextResponse.json({
      understood: result.understood,
      facts: result.facts,
      solution: result.facts ? mainSolution(result.facts, seed.solutions) : null,
      provider: result.provider,
      ms: result.ms,
      hidden: result.hidden,
    });
  } finally {
    slot.release(calls);
  }
}
