import { NextResponse } from 'next/server';
import { SiteBodySchema, V12_LIMITS } from '@/contracts/v12';
import { seed } from '@/seed';
import { takeModelSlot } from '@/server/session';
import { bad, guarded, readJson, shownProvider, visitor } from '@/server/visitor';
import { companyFromSite } from '@/services/v12-site';

/**
 * Карточка компании по её сайту: название, чем занимается, отрасль и город для брифа.
 * Человек вписал адрес в поле Название или сайт компании. Не адрес, сайт не открылся или страница пустая: found false.
 * Содержимое страницы наружу не отдаётся. Запрос без куки посетителя чужие сайты не трогает.
 */
export async function POST(request: Request) {
  return guarded(async () => {
    const { id, fresh } = await visitor();
    const raw = await readJson(request, V12_LIMITS.bodyBytes);
    if (!raw.ok) return raw.response;
    const body = SiteBodySchema.safeParse(raw.data);
    if (!body.success) return bad('Нужен адрес сайта');
    if (fresh) return NextResponse.json({ found: false, host: '', name: '', about: '', industry: null, city: null, provider: 'rules', ms: 0 });
    const slot = takeModelSlot(`v12:${id}`, 2);
    if (!slot) return bad('Предыдущий запрос ещё выполняется. Подождите несколько секунд и повторите', 429);
    let calls = 0;
    try {
      const result = await companyFromSite({ url: body.data.url, visitor: id }, seed.industries, seed.solutions, {
        providers: slot.allowModel ? undefined : [],
        signal: request.signal,
      });
      calls = result.attempts;
      const { found, host, name, about, industry, city, why, provider, ms } = result;
      return NextResponse.json({ found, host, name, about, industry, city, why, provider: shownProvider(provider), ms });
    } finally {
      slot.release(calls);
    }
  });
}
