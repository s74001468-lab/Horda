import { z } from 'zod';
import { SITE_ABOUT, SITE_NAME, type SiteResponse, type V12Provider } from '../contracts/v12';
import type { Industry, Solution } from '../contracts';
import { maskPersonal } from '../core/mask';
import { generateJson } from '../llm';
import { fetchPage, normalizeSiteUrl, pageFacts, type FetchDeps, type PageFacts } from '../server/safe-fetch';
import type { ModelDeps } from './diagnostic';
import { cityIn, industryFor } from './v12';
import { forbiddenIn, plainText, providerOf } from './v12-brief';
import { siteSystemPrompt } from './v12-prompts';

/**
 * Карточка компании по её сайту: человек вписал адрес в поле Название или сайт компании,
 * сервер читает главную страницу и отдаёт название, чем занимается компания, отрасль и город.
 * Сайт подставляет это в бриф, чтобы человеку меньше вводить руками. Всё можно поправить.
 *
 * Модель видит только текст страницы и пишет только то, что на ней есть: название и город сверяются с текстом,
 * число в описании не проходит. Без модели и при её отказе название и описание берутся из заголовка и описания страницы.
 */

export const PROMPT_VERSION_SITE = 'v1';

/** Пределы в памяти процесса: чужие сайты запрашиваются не чаще, чем нужно людям */
export const SITE_USE = { concurrent: 4, perDay: 30, /** на весь процесс за сутки: куку посетителя можно подделать, общий предел подделать нельзя */ totalPerDay: 2000 } as const;
type SiteState = { active: number; days: Map<string, { day: string; count: number }>; total: { day: string; count: number } };
const g = globalThis as typeof globalThis & { __v12Site?: SiteState };
const state = (): SiteState => (g.__v12Site ??= { active: 0, days: new Map(), total: { day: '', count: 0 } });
/** Сброс счётчиков: для тестов */
export function resetSiteState() {
  g.__v12Site = { active: 0, days: new Map(), total: { day: '', count: 0 } };
}
const today = () => new Date().toISOString().slice(0, 10);
function takeDay(visitor: string): boolean {
  const days = state().days;
  const d = today();
  const total = (state().total ??= { day: '', count: 0 });
  if (total.day !== d) {
    total.day = d;
    total.count = 0;
  }
  if (total.count >= SITE_USE.totalPerDay) return false;
  const row = days.get(visitor);
  if (!row || row.day !== d) {
    if (days.size > 50_000) for (const [k, v] of days) if (v.day !== d) days.delete(k);
    days.set(visitor, { day: d, count: 1 });
    total.count += 1;
    return true;
  }
  if (row.count >= SITE_USE.perDay) return false;
  row.count += 1;
  total.count += 1;
  return true;
}

const CompanySiteSchema = z.object({
  found: z.boolean().default(false),
  name: z.string().max(200).default(''),
  about: z.string().max(400).default(''),
  industry: z.string().max(80).default(''),
  city: z.string().max(80).default(''),
});
type CompanySite = z.infer<typeof CompanySiteSchema>;

const flat = (text: string) => text.toLowerCase().replace(/ё/g, 'е').replace(/["'`]/g, '').replace(/\s+/g, ' ').trim();
const mask = (text: string) => maskPersonal(text).text;
const HYPE = /лучш|надежн|надёжн|лидер|качествен|профессионал|уникальн|№\s*1|номер один/i;

/** Название с сайта: без кавычек и правовой формы, в пределах длины и только если оно есть на странице */
export function cleanName(raw: string, page: string): string {
  const name = plainText(raw)
    .replace(/^(?:ООО|ОАО|ЗАО|ПАО|АО|ИП|НКО)\s+/i, '')
    .replace(/[.,;:]+$/, '')
    .trim();
  if (name.length < 2 || name.length > SITE_NAME) return '';
  return flat(page).includes(flat(name)) ? name : '';
}

/** Что не так с фразой о компании. null: годится */
export function aboutProblem(raw: string): string | null {
  const about = plainText(raw);
  if (about.length < 15) return 'фраза о компании слишком короткая';
  if (about.length > SITE_ABOUT) return `фраза о компании должна быть до ${SITE_ABOUT - 20} знаков`;
  if (/\d/.test(about)) return 'во фразе о компании не должно быть чисел';
  if (HYPE.test(about)) return 'во фразе о компании не должно быть рекламных слов';
  return forbiddenIn(about);
}

const lowerFirst = (text: string) => (/^[А-ЯЁA-Z][а-яёa-z]/.test(text) ? text.charAt(0).toLowerCase() + text.slice(1) : text);

/** Название из заголовка страницы: до первого разделителя */
const nameFromTitle = (title: string) =>
  plainText(title.split(/\s[|·:]\s|\s[-–—]\s/)[0] ?? '')
    .replace(/^(?:ООО|ОАО|ЗАО|ПАО|АО|ИП)\s+/i, '')
    .trim();

type SiteDeps = ModelDeps & { fetch?: FetchDeps };

const empty = (host: string, ms: number, why: SiteResponse['why'] = null): SiteResponse => ({ found: false, host, name: '', about: '', industry: null, city: null, why, provider: 'rules', ms });

/** Разметка организации на странице (JSON-LD, schema.org): название, описание, город. Многие сайты на конструкторах её ставят */
export function orgFacts(html: string): { name: string; description: string; city: string } {
  const out = { name: '', description: '', city: '' };
  const blocks = html.slice(0, 600_000).match(/<script[^<>]*application\/ld\+json[^<>]*>[\s\S]{0,20000}?<\/script>/gi) ?? [];
  for (const block of blocks.slice(0, 6)) {
    let data: unknown;
    try {
      data = JSON.parse(block.replace(/^<script[^<>]*>/i, '').replace(/<\/script>$/i, ''));
    } catch {
      continue;
    }
    const items = (Array.isArray(data) ? data : [data]).flatMap((item) => (item && typeof item === 'object' && Array.isArray((item as { '@graph'?: unknown[] })['@graph']) ? (item as { '@graph': unknown[] })['@graph'] : [item]));
    for (const item of items) {
      if (!item || typeof item !== 'object') continue;
      const o = item as Record<string, unknown>;
      const raw = o['@type'];
      const type = typeof raw === 'string' ? raw : Array.isArray(raw) ? raw.filter((x) => typeof x === 'string').join(' ') : '';
      if (!/Organization|LocalBusiness|Store|Restaurant|Hotel|Corporation|MedicalBusiness|AutoDealer|Company/i.test(type)) continue;
      if (!out.name && typeof o.name === 'string') out.name = o.name.slice(0, 120);
      if (!out.description && typeof o.description === 'string') out.description = o.description.slice(0, 300);
      const address = o.address as Record<string, unknown> | undefined;
      if (!out.city && address && typeof address === 'object' && typeof address.addressLocality === 'string') out.city = address.addressLocality.slice(0, 60);
    }
  }
  return out;
}

/** Карточка компании по адресу сайта. Никогда не бросает исключений. attempts: сколько раз вызвана модель */
export async function companyFromSite(
  input: { url: string; visitor: string },
  industries: Industry[],
  catalog: Solution[],
  deps: SiteDeps = {},
): Promise<SiteResponse & { attempts: number }> {
  const started = Date.now();
  const url = normalizeSiteUrl(input.url);
  const host = url ? url.hostname.replace(/^www\./, '') : '';
  const done = (body: SiteResponse, attempts = 0) => ({ ...body, ms: Date.now() - started, attempts });
  if (!url) return done(empty('', 0));

  const s = state();
  if (s.active >= SITE_USE.concurrent || !takeDay(input.visitor)) return done(empty(host, 0));
  s.active += 1;
  let facts: PageFacts;
  try {
    const page = await fetchPage(url.toString(), deps.fetch);
    if (!page.ok) return done(empty(host, 0, page.reason === 'blocked' || page.reason === 'unreachable' ? 'closed' : null));
    facts = pageFacts(page.html);
    // разметка организации дополняет то, чего нет в шапке страницы
    const org = orgFacts(page.html);
    if (!facts.siteName && org.name) facts.siteName = org.name;
    if (!facts.description && org.description) facts.description = org.description;
    if (org.city) facts.text = `${facts.text} ${org.city}`.trim();
  } finally {
    s.active -= 1;
  }

  // Всё, что есть на странице: по этому тексту сверяются название и город
  const pageText = [facts.title, facts.siteName, facts.description, ...facts.headings, facts.text].filter(Boolean).join('\n');
  if (flat(pageText).length < 40) return done(empty(host, 0, 'empty'));

  // Запасной ответ без модели: только то, что сайт сам написал о себе в заголовке и описании
  const ruleName = cleanName(facts.siteName, pageText) || cleanName(nameFromTitle(facts.title), pageText);
  const ruleAboutRaw = lowerFirst(plainText(facts.description).replace(/[.!]+$/, ''));
  const ruleAbout = aboutProblem(ruleAboutRaw) ? '' : ruleAboutRaw;
  const ruleIndustry = industryFor(pageText, null, [], industries, catalog);
  const ruleCity = cityIn(pageText);
  const rules: SiteResponse = { found: Boolean(ruleName || ruleAbout), host, name: ruleName, about: ruleAbout, industry: ruleIndustry, city: ruleCity, why: null, provider: 'rules', ms: 0 };

  const user = JSON.stringify({
    адрес: host,
    заголовок: mask(facts.title) || null,
    'название сайта': mask(facts.siteName) || null,
    описание: mask(facts.description) || null,
    заголовки: facts.headings.map(mask),
    'текст страницы': mask(facts.text),
  });
  const answer = await generateJson({
    node: 'company_site',
    version: PROMPT_VERSION_SITE,
    system: siteSystemPrompt(industries),
    user,
    schema: CompanySiteSchema,
    fallback: (): CompanySite => ({ found: false, name: '', about: '', industry: '', city: '' }),
    maxTokens: 300,
    // Повтор только из-за фразы о компании: остальные поля проверяются поштучно после ответа
    check: (data) => (data.found ? aboutProblem(data.about) : null),
    ...deps,
  });
  const provider: V12Provider | null = providerOf(answer.provider, `site\n${user}`);
  if (!provider || !answer.data.found) return done(provider && !answer.data.found ? { ...empty(host, 0), provider } : rules, answer.attempts);

  const about = aboutProblem(answer.data.about) ? '' : lowerFirst(plainText(answer.data.about).replace(/[.!]+$/, ''));
  const name = cleanName(answer.data.name, pageText) || ruleName;
  const industry = industries.some((item) => item.id === answer.data.industry) ? answer.data.industry : ruleIndustry;
  // Город принимается, только если он назван на странице
  const cityRaw = plainText(answer.data.city);
  const city = cityRaw && cityRaw.length <= 60 && flat(pageText).includes(flat(cityRaw).slice(0, Math.max(4, cityRaw.length - 2))) ? cityRaw : ruleCity;
  return done({ found: Boolean(name || about), host, name, about, industry, city, why: null, provider, ms: 0 }, answer.attempts);
}
