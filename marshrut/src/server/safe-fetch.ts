import { lookup as dnsLookup, Resolver } from 'node:dns/promises';
import http from 'node:http';
import https from 'node:https';
import zlib from 'node:zlib';

/**
 * Загрузка чужой страницы по адресу, который ввёл посетитель. Адрес чужой, поэтому сервер защищён от обращений к самому себе:
 * - только http и https, только доменное имя с зоной, без порта, логина и адреса цифрами;
 * - имя разрешается в адреса, и каждый должен быть внешним IPv4: внутренние сети, петля и служебные диапазоны отклоняются;
 * - соединение идёт ровно на проверенный адрес (подмена ответа DNS между проверкой и запросом не сработает);
 * - переадресации идут вручную, каждая проходит ту же проверку, не больше трёх;
 * - читается только начало страницы, время ограничено, куки и заголовки посетителя не передаются.
 * Клиенту содержимое страницы не возвращается: сервис отдаёт только проверенные поля, это не прокси.
 */

export const SITE_LIMITS = {
  urlChars: 200,
  /** Сколько байт страницы читаем: шапки и первого экрана хватает, чтобы понять, чем занята компания */
  bytes: 400_000,
  /** На всё: оба варианта адреса, переадресации и чтение страницы */
  timeoutMs: 10_000,
  /** Одному варианту адреса (без www, с www) */
  attemptMs: 6_000,
  redirects: 3,
} as const;

/** Адрес сайта из поля Название или сайт компании. null: это не адрес сайта (название словами, адрес цифрами, внутреннее имя) */
export function normalizeSiteUrl(input: string): URL | null {
  const raw = input.trim();
  if (!raw || raw.length > SITE_LIMITS.urlChars || /\s/.test(raw)) return null;
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
  } catch {
    return null;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
  if (url.username || url.password || url.port) return null;
  const host = url.hostname.toLowerCase();
  // Домен из меток с буквенной зоной (в том числе xn-- для кириллицы). Адрес цифрами сюда не проходит
  if (!/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:[a-z]{2,24}|xn--[a-z0-9-]{2,40})$/.test(host)) return null;
  if (/(?:^|\.)(?:local|localhost|internal|intranet|lan|home|corp|test|invalid|example|onion)$/.test(host)) return null;
  url.hash = '';
  return url;
}

/** Внешний адрес IPv4: не внутренняя сеть, не петля, не служебный диапазон */
export function isPublicIPv4(ip: string): boolean {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(ip);
  if (!m) return false;
  const [a, b, c, d] = [Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4])];
  if (a > 255 || b > 255 || c > 255 || d > 255) return false;
  if (a === 0 || a === 10 || a === 127 || a >= 224) return false;
  if (a === 100 && b >= 64 && b <= 127) return false;
  if (a === 169 && b === 254) return false;
  if (a === 172 && b >= 16 && b <= 31) return false;
  if (a === 192 && b === 168) return false;
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return false;
  if (a === 198 && (b === 18 || b === 19)) return false;
  if (a === 198 && b === 51 && c === 100) return false;
  if (a === 203 && b === 0 && c === 113) return false;
  return true;
}

export type RawPage = { status: number; headers: Record<string, string | string[] | undefined>; body: Buffer };
export type FetchDeps = {
  /** Адреса IPv4 для имени. В тестах подставляется свой */
  resolve?: (host: string) => Promise<string[]>;
  /** Один запрос на проверенный адрес. В тестах подставляется свой */
  request?: (url: URL, ip: string, signal: AbortSignal) => Promise<RawPage>;
};
export type PageResult = { ok: true; url: string; html: string } | { ok: false; reason: 'bad_url' | 'private' | 'no_host' | 'http_error' | 'unreachable' | 'blocked' | 'not_html' | 'too_many_redirects' };

/**
 * Адреса IPv4 для имени с ограничением времени: медленный DNS не должен держать запрос дольше двух-четырёх секунд.
 * Если свой запрос к DNS в этом окружении не работает, остаётся системный, но ждём его не дольше 2,5 секунды.
 */
async function resolveV4(host: string): Promise<string[]> {
  try {
    return await new Resolver({ timeout: 2000, tries: 2 }).resolve4(host);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'ENOTFOUND' || code === 'ENODATA' || code === 'ETIMEOUT') return [];
  }
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      dnsLookup(host, { all: true, family: 4 }).then((list) => list.map((item) => item.address)),
      new Promise<string[]>((_, reject) => {
        timer = setTimeout(() => reject(new Error('dns timeout')), 2500);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

/** GET на заранее проверенный адрес: имя для TLS и заголовка Host прежнее, а соединение идёт на ip */
function requestPinned(url: URL, ip: string, signal: AbortSignal): Promise<RawPage> {
  return new Promise((resolve, reject) => {
    const secure = url.protocol === 'https:';
    const lib = secure ? https : http;
    const req = lib.request(
      {
        host: url.hostname,
        ...(secure ? { servername: url.hostname } : {}),
        port: secure ? 443 : 80,
        path: `${url.pathname}${url.search}`,
        method: 'GET',
        agent: false,
        signal,
        headers: {
          // Обычная строка браузера: многие сайты не отвечают незнакомым программам
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
          Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.1',
          'Accept-Language': 'ru,en;q=0.8',
          'Accept-Encoding': 'gzip',
        },
        // Имя уже проверено и разрешено: отдаём ровно этот адрес, второй раз DNS не спрашиваем
        lookup: ((_host: string, options: { all?: boolean }, cb: (...args: unknown[]) => void) =>
          options?.all ? cb(null, [{ address: ip, family: 4 }]) : cb(null, ip, 4)) as never,
      },
      (res) => {
        const chunks: Buffer[] = [];
        let size = 0;
        let settled = false;
        const finish = () => {
          if (settled) return;
          settled = true;
          resolve({ status: res.statusCode ?? 0, headers: res.headers, body: Buffer.concat(chunks) });
        };
        res.on('data', (chunk: Buffer) => {
          const room = SITE_LIMITS.bytes - size;
          if (room <= 0) return;
          chunks.push(chunk.length > room ? chunk.subarray(0, room) : chunk);
          size += Math.min(chunk.length, room);
          // Начало страницы прочитано: остальное не нужно, соединение закрываем
          if (size >= SITE_LIMITS.bytes) {
            finish();
            res.destroy();
          }
        });
        res.on('end', finish);
        res.on('close', finish);
        res.on('error', () => finish());
      },
    );
    req.on('error', reject);
    req.end();
  });
}

const header = (headers: RawPage['headers'], name: string) => {
  const value = headers[name];
  return (Array.isArray(value) ? value[0] : value) ?? '';
};

/**
 * Распаковка сжатого ответа. Страница читается не до конца, поэтому поток может быть оборван: берём то, что распаковалось.
 * Распакованный размер ограничен: сжатая бомба сервер не заполнит. null: распаковать не удалось.
 */
export function unpack(body: Buffer, encoding: string): Buffer | null {
  const kind = encoding.trim().toLowerCase();
  if (!kind || kind === 'identity') return body;
  const maxOutputLength = SITE_LIMITS.bytes * 8;
  try {
    if (kind === 'gzip' || kind === 'x-gzip') return zlib.gunzipSync(body, { finishFlush: zlib.constants.Z_SYNC_FLUSH, maxOutputLength });
    if (kind === 'deflate') return zlib.inflateSync(body, { finishFlush: zlib.constants.Z_SYNC_FLUSH, maxOutputLength });
    if (kind === 'br') return zlib.brotliDecompressSync(body, { finishFlush: zlib.constants.BROTLI_OPERATION_FLUSH, maxOutputLength });
  } catch {
    return null;
  }
  return null;
}

/** Страница-проверка защиты от роботов вместо сайта. Настоящая главная почти всегда длиннее и с заголовком */
export function looksLikeChallenge(html: string): boolean {
  const head = html.slice(0, 20_000);
  const title = /<title[^<>]*>([^<]*)</i.exec(head)?.[1]?.trim() ?? '';
  // скрипты и стили вырезаем по всей странице: на странице-проверке скрипт длинный и не кончается в первых 20 000 знаках
  const text = stripBlocks(html.slice(0, 600_000)).replace(/<[^<>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  // признаки ищем в meta robots, заголовке и видимом тексте, а не в скриптах: обычный сайт с reCAPTCHA закрытым не считается
  const robots = /<meta[^<>]*name=["']?robots["']?[^<>]*>/i.exec(head)?.[0] ?? '';
  const marks = /noai/i.test(robots) || /captcha|challenge|ddos-guard|ddos protection|checking your browser|проверка браузера|access denied|доступ ограничен/i.test(`${title} ${text.slice(0, 600)}`);
  return (marks && text.length < 600) || (!title && text.length < 80 && html.length < 60_000);
}

/** Текст страницы в нужной кодировке: из заголовка, из meta, иначе UTF-8. Российские сайты часто отдают windows-1251 */
export function decodePage(body: Buffer, contentType: string): string {
  const fromHeader = /charset=["']?([a-z0-9_-]+)/i.exec(contentType)?.[1];
  const fromMeta = /<meta[^>]+charset=["']?\s*([a-z0-9_-]+)/i.exec(body.subarray(0, 4096).toString('latin1'))?.[1];
  for (const label of [fromHeader, fromMeta, 'utf-8']) {
    if (!label) continue;
    try {
      return new TextDecoder(label.toLowerCase()).decode(body);
    } catch {
      /* неизвестная кодировка: пробуем следующую */
    }
  }
  return body.toString('utf8');
}

/**
 * Загружает страницу с проверкой адреса на каждом шаге. Никогда не бросает исключений.
 * Адрес без www не открылся: одна попытка с www (и наоборот), у многих сайтов живёт только один из двух.
 */
export async function fetchPage(input: string, deps: FetchDeps = {}): Promise<PageResult> {
  const url = normalizeSiteUrl(input);
  if (!url) return { ok: false, reason: 'bad_url' };
  const started = Date.now();
  const first = await fetchOne(url, deps, Math.min(SITE_LIMITS.attemptMs, SITE_LIMITS.timeoutMs));
  if (first.ok || (first.reason !== 'unreachable' && first.reason !== 'no_host')) return first;
  const left = SITE_LIMITS.timeoutMs - (Date.now() - started);
  if (left < 1500) return first;
  const other = new URL(url.toString());
  other.hostname = url.hostname.startsWith('www.') ? url.hostname.slice(4) : `www.${url.hostname}`;
  const second = normalizeSiteUrl(other.toString());
  if (!second) return first;
  const again = await fetchOne(second, deps, Math.min(SITE_LIMITS.attemptMs, left));
  return again.ok ? again : first;
}

async function fetchOne(start: URL, deps: FetchDeps, budgetMs: number): Promise<PageResult> {
  const resolve = deps.resolve ?? resolveV4;
  const request = deps.request ?? requestPinned;
  let url = start;
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), budgetMs);
  try {
    for (let hop = 0; hop <= SITE_LIMITS.redirects; hop++) {
      let addresses: string[];
      try {
        addresses = await resolve(url.hostname);
      } catch {
        return { ok: false, reason: 'no_host' };
      }
      // Хоть один внутренний адрес у имени: не идём совсем, даже если рядом есть внешний
      if (!addresses.length || !addresses.every(isPublicIPv4)) return { ok: false, reason: addresses.length ? 'private' : 'no_host' };
      let page: RawPage;
      try {
        // Первой попытке по https даём 3 секунды: если порт 443 молчит, остаётся время попробовать http
        const first = hop === 0 && url.protocol === 'https:' && typeof AbortSignal.any === 'function';
        page = await request(url, addresses[0], first ? AbortSignal.any([ctl.signal, AbortSignal.timeout(Math.min(3500, budgetMs))]) : ctl.signal);
      } catch {
        // https не ответил: один раз пробуем http, многие маленькие сайты живут без сертификата
        if (url.protocol === 'https:' && hop === 0 && !ctl.signal.aborted) {
          url = new URL(`http://${url.host}${url.pathname}${url.search}`);
          continue;
        }
        return { ok: false, reason: 'unreachable' };
      }
      if (page.status >= 300 && page.status < 400) {
        const next = header(page.headers, 'location');
        let target: URL | null = null;
        try {
          target = next ? normalizeSiteUrl(new URL(next, url).toString()) : null;
        } catch {
          target = null;
        }
        if (!target) return { ok: false, reason: 'unreachable' };
        url = target;
        continue;
      }
      // Защита от роботов отвечает 401, 403, 429 или 503 вместо страницы
      if ([401, 403, 429, 503].includes(page.status)) return { ok: false, reason: 'blocked' };
      if (page.status < 200 || page.status >= 300) return { ok: false, reason: 'http_error' };
      const type = header(page.headers, 'content-type');
      if (type && !/text\/html|application\/xhtml/i.test(type)) return { ok: false, reason: 'not_html' };
      const body = unpack(page.body, header(page.headers, 'content-encoding'));
      if (!body) return { ok: false, reason: 'not_html' };
      const html = decodePage(body, type);
      // Страница-проверка вы не робот: без заголовка, с запретом для роботов и ИИ или со словами проверки, почти без текста
      if (looksLikeChallenge(html)) return { ok: false, reason: 'blocked' };
      return { ok: true, url: url.toString(), html };
    }
    return { ok: false, reason: 'too_many_redirects' };
  } finally {
    clearTimeout(timer);
  }
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', laquo: '"', raquo: '"', mdash: '-', ndash: '-', hellip: '...', copy: '', reg: '', trade: '' };
const decodeEntities = (text: string) =>
  text
    .replace(/&#(\d{2,6});/g, (_, code) => String.fromCodePoint(Math.min(Number(code), 0x10ffff)))
    .replace(/&#x([0-9a-f]{2,6});/gi, (_, code) => String.fromCodePoint(Math.min(parseInt(code, 16), 0x10ffff)))
    .replace(/&([a-z]{2,8});/gi, (all, name) => ENTITIES[name.toLowerCase()] ?? ' ');
/** Теги убираются выражением без возвратов: незакрытая скобка не заставляет читать текст до конца на каждом шаге */
const tidy = (text: string) => decodeEntities(text.replace(/<[^<>]*>/g, ' ')).replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim();

export type PageFacts = { title: string; description: string; siteName: string; headings: string[]; text: string };

/** Сколько знаков разметки разбираем: шапка и первый экран. Остальное не читаем */
const HTML_CHARS = 600_000;

/**
 * Убирает комментарии и блоки, текста которых человек не видит (скрипты, стили и подобное), за один проход.
 * Незакрытый блок вырезается до конца текста. Чужая страница может быть испорчена нарочно, поэтому здесь нет выражений,
 * которые на каждой открывающей скобке читают текст до конца: время разбора растёт вместе с длиной, а не с её квадратом.
 */
export function stripBlocks(html: string): string {
  const open = /<!--|<(script|style|noscript|template|svg|iframe|select|textarea)\b/gi;
  let out = '';
  let pos = 0;
  let m: RegExpExecArray | null;
  while ((m = open.exec(html))) {
    out += `${html.slice(pos, m.index)} `;
    let end: number;
    if (!m[1]) {
      const at = html.indexOf('-->', m.index + 4);
      end = at < 0 ? html.length : at + 3;
    } else {
      const close = new RegExp(`</${m[1]}\\s*>`, 'gi');
      close.lastIndex = m.index;
      const found = close.exec(html);
      end = found ? found.index + found[0].length : html.length;
    }
    pos = end;
    open.lastIndex = end;
    if (end >= html.length) break;
  }
  return out + html.slice(pos);
}

/** Текст между открывающим тегом на месте from и ближайшим закрывающим. Нет закрывающего: не больше max знаков */
function inner(html: string, from: number, close: RegExp, max: number): string {
  close.lastIndex = from;
  const found = close.exec(html);
  return html.slice(from, Math.min(found ? found.index : html.length, from + max));
}

/** Из разметки страницы: заголовок, описание, название сайта, заголовки первого уровня и видимый текст без скриптов и стилей */
export function pageFacts(html: string, textChars = 2600): PageFacts {
  const clean = stripBlocks(html.slice(0, HTML_CHARS));
  // Теги meta живут в шапке: берём их из начала страницы, не больше двухсот
  const metas = (clean.slice(0, 150_000).match(/<meta\b[^<>]{0,1200}>/gi) ?? []).slice(0, 200);
  const meta = (key: string) => {
    const named = new RegExp(`(?:name|property)\\s*=\\s*["']?${key}["'\\s/>]`, 'i');
    for (const tag of metas) {
      if (!named.test(tag)) continue;
      const content = /content\s*=\s*"([^"]*)"/i.exec(tag)?.[1] ?? /content\s*=\s*'([^']*)'/i.exec(tag)?.[1] ?? '';
      return tidy(content).slice(0, 300);
    }
    return '';
  };
  const titleTag = /<title\b[^<>]*>/i.exec(clean);
  const title = titleTag ? tidy(inner(clean, titleTag.index + titleTag[0].length, /<\/title/gi, 400)).slice(0, 200) : '';
  const headings: string[] = [];
  const heading = /<h[12]\b[^<>]*>/gi;
  let h: RegExpExecArray | null;
  let tries = 0;
  while (headings.length < 8 && tries < 24 && (h = heading.exec(clean))) {
    tries += 1;
    const text = tidy(inner(clean, h.index + h[0].length, /<\/h[12]/gi, 600)).slice(0, 160);
    if (text) headings.push(text);
  }
  const bodyTag = /<body\b[^<>]*>/i.exec(clean);
  // Видимого текста нужно немного: читаем начало тела, а не всю страницу
  const body = (bodyTag ? clean.slice(bodyTag.index + bodyTag[0].length) : clean).slice(0, 200_000);
  const bodyTitle = /<title\b[^<>]*>/i.exec(body);
  const visible = bodyTitle ? body.slice(0, bodyTitle.index) + body.slice(bodyTitle.index + bodyTitle[0].length + inner(body, bodyTitle.index + bodyTitle[0].length, /<\/title/gi, 400).length) : body;
  return {
    title,
    description: meta('description') || meta('og:description'),
    siteName: meta('og:site_name'),
    headings,
    text: tidy(visible).slice(0, textChars),
  };
}
