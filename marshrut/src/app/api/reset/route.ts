import { NextResponse } from 'next/server';
import { bad, currentSession } from '@/server/session';
import { resetAll, resetSession } from '@/store';

/**
 * Сброс демо. Без параметров чистит ТЗ, заявки и записи портфолио своей сессии: чужой показ не страдает,
 * журнал событий и метки входа остаются, человек не выпадает из замера.
 * Полный сброс живых данных: ?all=1 и заголовок x-admin-token, равный переменной ADMIN_TOKEN.
 */
export async function POST(request: Request) {
  if (new URL(request.url).searchParams.get('all') === '1') {
    const token = process.env.ADMIN_TOKEN;
    if (!token || request.headers.get('x-admin-token') !== token) return bad('Нужен ключ администратора', 403);
    resetAll();
    return NextResponse.json({ ok: true, scope: 'all' });
  }
  const session = await currentSession();
  resetSession(session.id);
  return NextResponse.json({ ok: true, scope: 'session' });
}
