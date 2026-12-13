import { beforeEach, describe, expect, it } from 'vitest';
import { SiteResponseSchema } from '../../contracts/v12';
import { clearLLMCache } from '../../llm';
import type { LLMProvider } from '../../llm/types';
import { seed } from '../../seed';
import { gzipSync } from 'node:zlib';
import { decodePage, fetchPage, isPublicIPv4, looksLikeChallenge, normalizeSiteUrl, pageFacts, SITE_LIMITS, stripBlocks, unpack, type FetchDeps, type RawPage } from '../../server/safe-fetch';
import { aboutProblem, cleanName, companyFromSite, orgFacts, resetSiteState, SITE_USE } from '../v12-site';

const html = (body: string, head = '') => `<!doctype html><html><head><title>Теплицы Кубани: овощи круглый год</title>${head}</head><body>${body}</body></html>`;
const PAGE = html(
  '<script>alert("не текст")</script><style>.a{color:red}</style><h1>Тепличный комплекс в Тимашёвске</h1><p>Выращиваем томаты и огурцы для торговых сетей юга России. Работаем с 2009 года, 12 гектаров теплиц. Звоните: +7 918 123-45-67</p>',
  '<meta name="description" content="Выращиваем томаты и огурцы в теплицах для торговых сетей юга России."><meta property="og:site_name" content="Теплицы Кубани">',
);
const ok = (body: string, type = 'text/html; charset=utf-8'): RawPage => ({ status: 200, headers: { 'content-type': type }, body: Buffer.from(body, 'utf8') });
const site = (pages: Record<string, RawPage>, ips: Record<string, string[]> = {}): FetchDeps & { asked: string[] } => {
  const asked: string[] = [];
  return {
    asked,
    resolve: async (host) => ips[host] ?? ['93.184.216.34'],
    request: async (url, ip) => {
      asked.push(`${url.toString()} -> ${ip}`);
      const page = pages[url.toString()];
      if (!page) throw new Error('нет такой страницы');
      return page;
    },
  };
};
const model = (reply: unknown, name = 'deepseek'): LLMProvider & { seen: string[] } => {
  const seen: string[] = [];
  return { name, seen, isConfigured: () => true, complete: async (request) => (seen.push(request.user), JSON.stringify(reply)) };
};
const run = (url: string, fetch: FetchDeps, providers: LLMProvider[] = [], visitor = 'v1') =>
  companyFromSite({ url, visitor }, seed.industries, seed.solutions, { fetch, providers });

beforeEach(() => {
  clearLLMCache();
  resetSiteState();
});

describe('адрес сайта и защита сервера', () => {
  it('адрес сайта отличается от названия компании, адреса цифрами и внутренние имена не проходят', () => {
    expect(normalizeSiteUrl('yug-dom.ru')?.toString()).toBe('https://yug-dom.ru/');
    expect(normalizeSiteUrl(' https://www.yug-dom.ru/about?x=1#top ')?.toString()).toBe('https://www.yug-dom.ru/about?x=1');
    expect(normalizeSiteUrl('теплицы.рф')?.hostname).toMatch(/^xn--/);
    for (const bad of ['Южный дом', 'ООО Ромашка', 'ромашка', 'http://127.0.0.1/', 'http://10.0.0.5', 'localhost', 'http://server.local', 'https://site.ru:8443/', 'ftp://site.ru', 'https://user:pass@site.ru', 'http://[::1]/', 'file:///etc/passwd'])
      expect(normalizeSiteUrl(bad), bad).toBeNull();
  });

  it('внешний адрес IPv4: внутренние сети, петля и служебные диапазоны закрыты', () => {
    for (const ip of ['93.184.216.34', '2.26.75.110', '172.32.0.1', '100.128.0.1']) expect(isPublicIPv4(ip), ip).toBe(true);
    for (const ip of ['127.0.0.1', '10.1.2.3', '192.168.1.1', '172.16.0.1', '172.31.255.255', '169.254.169.254', '100.64.0.1', '0.0.0.0', '224.0.0.1', '255.255.255.255', '::1', 'fe80::1', '999.1.1.1'])
      expect(isPublicIPv4(ip), ip).toBe(false);
  });

  it('имя, которое ведёт во внутреннюю сеть, не запрашивается', async () => {
    const inner = site({ 'https://evil.ru/': ok(PAGE) }, { 'evil.ru': ['10.0.0.7'] });
    expect(await fetchPage('evil.ru', inner)).toEqual({ ok: false, reason: 'private' });
    const mixed = site({ 'https://evil.ru/': ok(PAGE) }, { 'evil.ru': ['93.184.216.34', '169.254.169.254'] });
    expect(await fetchPage('evil.ru', mixed)).toEqual({ ok: false, reason: 'private' });
    expect(inner.asked).toHaveLength(0);
    expect(mixed.asked).toHaveLength(0);
  });

  it('переадресация проверяется заново: на внутренний адрес и на адрес цифрами не идём', async () => {
    const hop = (location: string): RawPage => ({ status: 302, headers: { location }, body: Buffer.alloc(0) });
    const toInner = site({ 'https://a.ru/': hop('https://inner.ru/') }, { 'inner.ru': ['192.168.0.10'] });
    expect(await fetchPage('a.ru', toInner)).toEqual({ ok: false, reason: 'private' });
    const toIp = site({ 'https://a.ru/': hop('http://169.254.169.254/latest/meta-data/') });
    expect(await fetchPage('a.ru', toIp)).toEqual({ ok: false, reason: 'unreachable' });
    const fine = site({ 'https://a.ru/': hop('/ru/'), 'https://a.ru/ru/': ok(PAGE) });
    expect(await fetchPage('a.ru', fine)).toMatchObject({ ok: true, url: 'https://a.ru/ru/' });
    const loop = site({ 'https://a.ru/': hop('https://a.ru/') });
    expect(await fetchPage('a.ru', loop)).toEqual({ ok: false, reason: 'too_many_redirects' });
  });

  it('адрес без www не открылся: одна попытка с www, и она тоже проходит проверку адреса', async () => {
    const onlyWww = site({ 'https://www.dom.ru/': ok(PAGE) });
    expect(await fetchPage('dom.ru', onlyWww)).toMatchObject({ ok: true, url: 'https://www.dom.ru/' });
    const onlyBare = site({ 'https://dom.ru/': ok(PAGE) });
    expect(await fetchPage('www.dom.ru', onlyBare)).toMatchObject({ ok: true, url: 'https://dom.ru/' });
    const innerWww = site({}, { 'www.dom.ru': ['10.0.0.1'] });
    expect(await fetchPage('dom.ru', innerWww)).toEqual({ ok: false, reason: 'unreachable' });
    expect(innerWww.asked.some((line) => line.includes('10.0.0.1'))).toBe(false);
  });

  it('https не ответил: одна попытка по http; не страница: отказ; кодировка windows-1251 читается', async () => {
    const plain = site({ 'http://old.ru/': ok(PAGE) });
    expect(await fetchPage('old.ru', plain)).toMatchObject({ ok: true, url: 'http://old.ru/' });
    const pdf = site({ 'https://a.ru/': { status: 200, headers: { 'content-type': 'application/pdf' }, body: Buffer.from('%PDF') } });
    expect(await fetchPage('a.ru', pdf)).toEqual({ ok: false, reason: 'not_html' });
    const cp1251 = Buffer.from([0xcf, 0xf0, 0xe8, 0xe2, 0xe5, 0xf2]);
    expect(decodePage(cp1251, 'text/html; charset=windows-1251')).toBe('Привет');
    expect(decodePage(Buffer.concat([Buffer.from('<meta charset="windows-1251">', 'latin1'), cp1251]), 'text/html')).toContain('Привет');
  });

  it('сжатый ответ распаковывается, оборванный тоже; сжатая бомба не раздувается', async () => {
    const packed = gzipSync(Buffer.from(PAGE, 'utf8'));
    const gz = site({ 'https://a.ru/': { status: 200, headers: { 'content-type': 'text/html', 'content-encoding': 'gzip' }, body: packed } });
    expect(await fetchPage('a.ru', gz)).toMatchObject({ ok: true });
    const cut = unpack(packed.subarray(0, packed.length - 12), 'gzip');
    expect(cut?.toString('utf8')).toContain('Теплицы Кубани');
    expect(unpack(gzipSync(Buffer.alloc(SITE_LIMITS.bytes * 20)), 'gzip')).toBeNull();
    expect(unpack(Buffer.from('не сжато'), 'zstd')).toBeNull();
  });

  it('из страницы берётся видимый текст: без скриптов, стилей и разметки', () => {
    const facts = pageFacts(PAGE);
    expect(facts.title).toBe('Теплицы Кубани: овощи круглый год');
    expect(facts.siteName).toBe('Теплицы Кубани');
    expect(facts.description).toContain('томаты и огурцы');
    expect(facts.headings).toEqual(['Тепличный комплекс в Тимашёвске']);
    expect(facts.text).toContain('Выращиваем томаты');
    expect(facts.text).not.toContain('alert');
    expect(facts.text).not.toContain('color:red');
    expect(pageFacts('<p>Мы &laquo;Южный&nbsp;дом&raquo; &amp; партнёры &#8212; строим</p>').text).toBe('Мы "Южный дом" & партнёры — строим');
  });
});

describe('испорченная разметка не занимает сервер', () => {
  it('тысячи незакрытых скриптов, заголовков, скобок и комментариев разбираются быстро', () => {
    const hostile = [
      '<script'.repeat(90_000),
      '<!--'.repeat(150_000),
      '<title>'.repeat(85_000),
      '<h1>'.repeat(150_000),
      '<'.repeat(600_000),
      '<meta '.repeat(100_000),
      '<body'.repeat(120_000),
      `<title>Дом</title>${'</script '.repeat(60_000)}`,
    ];
    for (const html of hostile) {
      const started = Date.now();
      pageFacts(html);
      expect(Date.now() - started, html.slice(0, 12)).toBeLessThan(1500);
    }
  });

  it('незакрытый скрипт вырезается до конца, закрытые блоки вырезаются по одному', () => {
    expect(stripBlocks('до <script>var a = 1;</script> между <STYLE>.a{}</STYLE > после').replace(/\s+/g, ' ')).toBe('до между после');
    expect(stripBlocks('видно <!-- скрыто --> видно <script>обрыв')).not.toContain('обрыв');
    expect(pageFacts(`<title>Южный дом</title><meta name="description" content="Строим дома, не 'коробки'"><body><h1>Дома <b>под ключ</b></h1><p>Текст</p>`)).toMatchObject({
      title: 'Южный дом',
      description: "Строим дома, не 'коробки'",
      headings: ['Дома под ключ'],
      text: 'Дома под ключ Текст',
    });
  });
});

describe('карточка компании по сайту', () => {
  it('модель заполняет карточку, личные данные со страницы до модели не доходят', async () => {
    const deepseek = model({ found: true, name: 'Теплицы Кубани', about: 'Выращивает томаты и огурцы в теплицах для торговых сетей юга России.', industry: 'agro', city: 'Тимашёвск' });
    const result = await run('https://teplicy.ru', site({ 'https://teplicy.ru/': ok(PAGE) }), [deepseek]);
    expect(SiteResponseSchema.safeParse(result).success).toBe(true);
    expect(result).toMatchObject({ found: true, host: 'teplicy.ru', name: 'Теплицы Кубани', about: 'выращивает томаты и огурцы в теплицах для торговых сетей юга России', industry: 'agro', city: 'Тимашёвск', provider: 'deepseek' });
    expect(deepseek.seen[0]).not.toContain('918');
    expect(deepseek.seen[0]).not.toContain('alert');
  });

  it('название и город, которых нет на странице, не принимаются; число и реклама во фразе дают повтор', async () => {
    const liar = model({ found: true, name: 'Агрохолдинг Юг', about: 'Лучший производитель овощей, 12 гектаров теплиц', industry: 'космос', city: 'Сочи' });
    const result = await run('teplicy.ru', site({ 'https://teplicy.ru/': ok(PAGE) }), [liar]);
    // Фраза модели не прошла и на повторе: остаётся то, что сайт сам написал о себе
    expect(result.attempts).toBe(2);
    // Сочи на странице нет; словарь городов Тимашёвск не знает, поэтому город остаётся пустым
    expect(result).toMatchObject({ name: 'Теплицы Кубани', industry: 'agro', city: null, provider: 'rules' });
    expect(result.about).toBe('выращиваем томаты и огурцы в теплицах для торговых сетей юга России');
    expect(aboutProblem('Строит дома за 3 месяца')).toMatch(/чисел/);
    expect(aboutProblem('надёжный поставщик стройматериалов для частных застройщиков')).toMatch(/рекламных/);
    expect(aboutProblem('строит частные дома под ключ в Краснодаре и пригородах')).toBeNull();
    expect(cleanName('ООО «Южный дом»', 'Компания Южный дом строит дома')).toBe('Южный дом');
    expect(cleanName('Северный дом', 'Компания Южный дом строит дома')).toBe('');
  });

  it('модель говорит, что это не сайт компании: карточка пустая', async () => {
    const parked = model({ found: false, name: '', about: '', industry: '', city: '' });
    const result = await run('parked.ru', site({ 'https://parked.ru/': ok(html('<p>Домен продаётся. Свяжитесь с владельцем, чтобы купить этот домен прямо сейчас.</p>')) }), [parked]);
    expect(result).toMatchObject({ found: false, name: '', about: '', provider: 'deepseek' });
  });

  it('без модели карточка собирается из заголовка и описания страницы', async () => {
    const result = await run('teplicy.ru', site({ 'https://teplicy.ru/': ok(PAGE) }));
    expect(result).toMatchObject({ found: true, name: 'Теплицы Кубани', provider: 'rules', attempts: 0 });
  });

  it('не адрес, сайт не открылся, пустая страница: found false и модель не вызывается', async () => {
    const deepseek = model({ found: true, name: 'X', about: 'что-то делает для кого-то в городе', industry: '', city: '' });
    expect(await run('Южный дом', site({}), [deepseek])).toMatchObject({ found: false, host: '' });
    expect(await run('down.ru', site({}), [deepseek])).toMatchObject({ found: false, host: 'down.ru' });
    expect(await run('empty.ru', site({ 'https://empty.ru/': ok('<html><body></body></html>') }), [deepseek])).toMatchObject({ found: false });
    expect(deepseek.seen).toHaveLength(0);
  });

  it('дневной предел посетителя: лишний запрос чужой сайт не трогает', async () => {
    const pages = site({ 'https://teplicy.ru/': ok(PAGE) });
    for (let i = 0; i < SITE_USE.perDay; i++) await run('teplicy.ru', pages, [], 'v9');
    const before = pages.asked.length;
    expect(await run('teplicy.ru', pages, [], 'v9')).toMatchObject({ found: false });
    expect(pages.asked.length).toBe(before);
  });
});

describe('сайт закрыт от программ', () => {
  it('страница-проверка вы не робот распознаётся, обычная страница нет', async () => {
    const challenge = '<!DOCTYPE html><html><head><meta name="robots" content="noindex, nofollow, noai"><title></title><style>body{margin:0}</style></head><body><script>var a=1</script></body></html>';
    expect(looksLikeChallenge(challenge)).toBe(true);
    expect(looksLikeChallenge('<html><head><title>Проверка браузера</title></head><body>Checking your browser before accessing</body></html>')).toBe(true);
    expect(looksLikeChallenge(PAGE)).toBe(false);
    // длинный скрипт проверки, который не кончается в начале страницы
    expect(looksLikeChallenge(`<html><head><meta name="robots" content="noai"><title></title></head><body>Loading...<script>${'var x = 1; '.repeat(3000)}</script></body></html>`)).toBe(true);
    const closed = site({ 'https://shop.ru/': ok(challenge) });
    expect(await fetchPage('shop.ru', closed)).toEqual({ ok: false, reason: 'blocked' });
    const forbidden = site({ 'https://shop.ru/': { status: 403, headers: {}, body: Buffer.alloc(0) } });
    expect(await fetchPage('shop.ru', forbidden)).toEqual({ ok: false, reason: 'blocked' });
    expect(await run('shop.ru', closed)).toMatchObject({ found: false, why: 'closed' });
  });

  it('разметка организации даёт название, описание и город', () => {
    const html = '<script type="application/ld+json">{"@context":"https://schema.org","@type":"LocalBusiness","name":"Южный дом","description":"Строим частные дома под ключ","address":{"addressLocality":"Краснодар"}}</script>';
    expect(orgFacts(html)).toEqual({ name: 'Южный дом', description: 'Строим частные дома под ключ', city: 'Краснодар' });
    expect(orgFacts('<script type="application/ld+json">не json</script>')).toEqual({ name: '', description: '', city: '' });
  });
});

