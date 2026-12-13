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
  return (await visitor()).id;
}

/**
 * Посетитель и то, пришла ли кука. fresh: true значит посетителя создал этот же запрос.
 * Сайт сначала зовёт me и получает куку, поэтому вызов модели без куки делает не сайт: модель ему не положена.
 */
export async function visitor(): Promise<{ id: string; fresh: boolean }> {
  const jar = await cookies();
  const existing = jar.get(VISITOR_COOKIE)?.value;
  if (existing && ID_FORMAT.test(existing)) return { id: existing, fresh: false };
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
  await withStore((store) => store.touchVisitor(id)).catch((error) => console.error('[v12] посетитель не записан:', (error as Error).message));
  return { id, fresh: true };
}

/** Имя модели наружу не уходит: сайту достаточно знать, отвечала модель или правила */
export const shownProvider = (provider: string): 'model' | 'rules' => (provider === 'rules' ? 'rules' : 'model');

export const bad = (message: string, status = 400) => NextResponse.json({ error: message }, { status });

export type BodyResult = { ok: true; data: unknown } | { ok: false; response: NextResponse };

const LOOPBACK = new Set(['localhost', '127.0.0.1', '[::1]']);
const hostOnly = (value: string) => value.trim().toLowerCase().replace(/:\d+$/, '');

/**
 * Запрос пришёл с нашей же страницы. Без этой проверки чужой сайт может слать запросы из браузеров
 * своих посетителей и сжечь суточный запас вызовов модели. У curl и серверных вызовов заголовка Origin нет.
 */
export function sameOrigin(request: Request): boolean {
  if (request.headers.get('sec-fetch-site') === 'cross-site') return false;
  const origin = request.headers.get('origin');
  if (!origin) return true;
  let from: string;
  try {
    from = new URL(origin).hostname.toLowerCase();
  } catch {
    return false;
  }
  const host = hostOnly(request.headers.get('x-forwarded-host') ?? request.headers.get('host') ?? '');
  // Локальный прокси разработки ходит на 127.0.0.1, а страница открыта на localhost
  return from === host || (LOOPBACK.has(from) && LOOPBACK.has(host));
}

/** Тело запроса с проверкой размера в байтах до разбора JSON */
export async function readJson(request: Request, maxBytes: number): Promise<BodyResult> {
  if (!sameOrigin(request)) return { ok: false, response: bad('Запрос с чужого сайта', 403) };
  // Только JSON: простые формы и text/plain браузер шлёт на чужой адрес без спроса
  const type = request.headers.get('content-type') ?? '';
  if (!type.toLowerCase().startsWith('application/json')) return { ok: false, response: bad('Нужен Content-Type: application/json', 415) };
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
