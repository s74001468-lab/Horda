import { beforeEach, describe, expect, it } from 'vitest';
import { ParseResponseSchema } from '../../contracts/v12';
import { clearLLMCache } from '../../llm';
import type { LLMProvider } from '../../llm/types';
import { seed } from '../../seed';
import { mockParse } from '../diagnostic';
import { cityIn, dictionaryTasks, parseText, systemsIn } from '../v12';

const PHRASE = 'Менеджеры не успевают отвечать на заявки с сайта, теряем около 120 тысяч в месяц, работаем в 1С';

const fakeModel = (name: string, reply: string): LLMProvider & { seen: string[] } => {
  const seen: string[] = [];
  return { name, seen, isConfigured: () => true, complete: async (request: { user: string }) => (seen.push(request.user), reply) };
};

beforeEach(() => clearLLMCache());

describe('разбор текста версии 12 без модели', () => {
  it('отвечает по договору: задачи, системы, потери, provider rules', async () => {
    const result = await parseText({ text: PHRASE, industry: null }, seed.solutions, seed.industries, { providers: [] });
    expect(ParseResponseSchema.safeParse(result).success).toBe(true);
    expect(result.provider).toBe('rules');
    expect(result.tasks[0]).toBe('requests-assistant');
    expect(result.tasks.length).toBeLessThanOrEqual(4);
    expect(result.systems).toEqual(expect.arrayContaining(['Сайт', '1С']));
    expect(result.loss).toBe(120_000);
  });

  it('потери без числа в тексте не придумываются', async () => {
    const result = await parseText({ text: 'Теряем заявки из WhatsApp, отвечаем поздно', industry: null }, seed.solutions, seed.industries, { providers: [] });
    expect(result.loss).toBeNull();
    expect(result.tasks[0]).toBe('requests-assistant');
  });

  it('отрасль с сайта сохраняется, неизвестная отбрасывается', async () => {
    const kept = await parseText({ text: PHRASE, industry: 'trade' }, seed.solutions, seed.industries, { providers: [] });
    expect(kept.industry).toBe('trade');
    const unknown = await parseText({ text: 'Дроны облетают поля, снимки никто не смотрит', industry: 'nope' }, seed.solutions, seed.industries, { providers: [] });
    expect(unknown.industry).toBe('agro');
  });

  it('бессмыслица даёт пустой разбор', async () => {
    const result = await parseText({ text: 'привет', industry: null }, seed.solutions, seed.industries, { providers: [] });
    expect(result).toMatchObject({ tasks: [], systems: [], city: null, loss: null, provider: 'rules' });
  });

  it('город, системы и словарь', () => {
    expect(cityIn('Работаем в Краснодаре и Анапе')).toBe('Краснодар');
    expect(cityIn('Сочинение не город')).toBeNull();
    expect(cityIn('филиал в Усть-Лабинске')).toBe('Усть-Лабинск');
    expect(systemsIn('ведём в Excel и 1C, заявки в Битрикс24', seed.solutions)).toEqual(['Excel', '1С', 'Битрикс24']);
    expect(dictionaryTasks('звонки никто не прослушивает', seed.solutions)[0]).toBe('call-analytics');
  });
});

describe('разбор текста версии 12 с моделью', () => {
  it('сначала задачи модели, дальше добор из словаря, личные данные закрыты', async () => {
    const parse = { ...mockParse(PHRASE, seed.solutions), solution_main: 'call-analytics', solution_alt: '' };
    const model = fakeModel('gigachat', JSON.stringify(parse));
    const result = await parseText({ text: `${PHRASE}. Пишите на boss@example.ru`, industry: null }, seed.solutions, seed.industries, { providers: [model] });
    expect(result.provider).toBe('gigachat');
    expect(result.tasks[0]).toBe('call-analytics');
    expect(result.tasks).toContain('requests-assistant');
    expect(model.seen[0]).not.toContain('boss@example.ru');
    // Повтор из кэша подписан той же моделью
    const again = await parseText({ text: `${PHRASE}. Пишите на boss@example.ru`, industry: null }, seed.solutions, seed.industries, { providers: [model] });
    expect(again.provider).toBe('gigachat');
  });

  it('отказ модели даёт разбор по словарю', async () => {
    const broken: LLMProvider = { name: 'yandex', isConfigured: () => true, complete: async () => { throw new Error('сеть'); } };
    const result = await parseText({ text: PHRASE, industry: null }, seed.solutions, seed.industries, { providers: [broken] });
    expect(result.provider).toBe('rules');
    expect(result.loss).toBe(120_000);
  });
});
