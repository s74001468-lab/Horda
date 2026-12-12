import { randomUUID } from 'node:crypto';
import { cookies, headers } from 'next/headers';
import { NextResponse } from 'next/server';
import { withStore } from '../store/v12';

/**
 * Посетитель версии 12 без регистрации: кука hvid на 180 дней.
 * Вызывать только из route handlers: серверные компоненты куку поставить не могут.
 */

export const VISITOR_COOKIE = 'hvid';
const HALF_YEAR = 60 * 60 * 24 * 180;
const ID_FORMAT = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** id посетителя из куки. Нет куки или она чужого вида: новый id, кука и строка в v12_visitors */
export async function visitorId(): Promise<string> {
  const jar = await cookies();
  const existing = jar.get(VISITOR_COOKIE)?.value;
  if (existing && ID_FORMAT.test(existing)) return existing;
  const id = randomUUID();
  // Флаг secure ставим по тому, как пришёл запрос: nginx передаёт схему в x-forwarded-proto.
  // Так кука работает и по https на домене, и по http на IP-адресе, пока домен не подключён.
  const proto = (await headers()).get('x-forwarded-proto');
  jar.set(VISITOR_COOKIE, id, {
    httpOnly: true,
    sameSite: 'lax',
    secure: proto === 'https',
    path: '/',
    maxAge: HALF_YEAR,
  });
  await withStore((store) => store.touchVisitor(id)).catch(() => undefined);
  return id;
}

export const bad = (message: string, status = 400) => NextResponse.json({ error: message }, { status });

export type BodyResult = { ok: true; data: unknown } | { ok: false; response: NextResponse };

/** Тело запроса с проверкой размера в байтах до разбора JSON */
export async function readJson(request: Request, maxBytes: number): Promise<BodyResult> {
  const text = await request.text().catch(() => null);
  if (text == null) return { ok: false, response: bad('Не удалось прочитать запрос') };
  if (Buffer.byteLength(text, 'utf8') > maxBytes) return { ok: false, response: bad('Слишком большой запрос', 413) };
  try {
    return { ok: true, data: JSON.parse(text) };
  } catch {
    return { ok: false, response: bad('Тело запроса не JSON') };
  }
}

/** Обёртка маршрута: необработанная ошибка отвечает 500 в форме { error } */
export async function guarded(run: () => Promise<Response>): Promise<Response> {
  try {
    return await run();
  } catch (error) {
    console.error('[v12]', (error as Error).message);
    return bad('Сервер не смог обработать запрос', 500);
  }
}
