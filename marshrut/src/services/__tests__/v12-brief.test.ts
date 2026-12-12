import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BriefInputSchema, BriefResponseSchema, MatchBodySchema, MatchResponseSchema } from '../../contracts/v12';
import { clearLLMCache } from '../../llm';
import type { LLMProvider } from '../../llm/types';
import { briefSummary, forbiddenIn, plainText, teamReasons } from '../v12-brief';

const BRIEF = BriefInputSchema.parse({
  text: 'Менеджеры не успевают отвечать на заявки с сайта, теряем около 120 тысяч в месяц, работаем в 1С, гостиница в Анапе. Пишите boss@example.ru',
  industry: 'Гостиницы и туризм',
  task: 'Помощник по заявкам',
  answers: [{ q: 'Откуда приходят заявки', a: 'Сайт, телефон' }],
  loss: 120000,
});
const MATCH = MatchBodySchema.parse({
  ...BRIEF,
  candidates: [
    { id: 'p-polden', name: 'Студия Полдень', about: 'Помощники по заявкам для гостиниц', project: 'Время ответа: 40 мин -> 5 мин, отель в Сочи', match: 87 },
    { id: 'p-uchet', name: 'Бюро Учёт', about: 'Связка сайта и 1С', project: null, match: 71 },
  ],
});

const fakeModel = (replies: string[]): LLMProvider & { seen: string[] } => {
  const seen: string[] = [];
  let i = 0;
  return { name: 'gigachat', seen, isConfigured: () => true, complete: async (request) => (seen.push(request.user), replies[Math.min(i++, replies.length - 1)]) };
};

const saved = process.env.LLM_PROVIDERS;
beforeEach(() => clearLLMCache());
afterEach(() => {
  process.env.LLM_PROVIDERS = saved;
});

describe('суть брифа', () => {
  it('без модели (LLM_PROVIDERS=mock) отвечает null и rules', async () => {
    process.env.LLM_PROVIDERS = 'mock';
    const result = await briefSummary(BRIEF);
    expect(BriefResponseSchema.safeParse(result).success).toBe(true);
    expect(result).toMatchObject({ summary: null, provider: 'rules' });
  });

  it('текст модели принимается, личные данные до модели закрыты', async () => {
    const summary = 'Менеджеры гостиницы в Анапе не успевают отвечать на заявки с сайта, и гости уходят. Нам нужно, чтобы каждая заявка получала ответ сразу и попадала в 1С.';
    const model = fakeModel([JSON.stringify({ summary })]);
    const result = await briefSummary(BRIEF, { providers: [model] });
    expect(result).toMatchObject({ summary, provider: 'gigachat' });
    expect(model.seen[0]).not.toContain('boss@example.ru');
    const again = await briefSummary(BRIEF, { providers: [model] });
    expect(again.provider).toBe('gigachat');
  });

  it('число, которого не было на входе, и обещание результата дают null', async () => {
    const model = fakeModel([
      JSON.stringify({ summary: 'Теряем 300 тысяч в месяц на заявках с сайта, менеджеры не успевают. Нужен помощник, который отвечает сразу.' }),
      JSON.stringify({ summary: 'Менеджеры не успевают отвечать на заявки с сайта. Нужен помощник, который гарантирует рост продаж на 30%.' }),
    ]);
    const result = await briefSummary(BRIEF, { providers: [model] });
    expect(result).toMatchObject({ summary: null, provider: 'rules' });
    expect(model.seen).toHaveLength(2);
  });

  it('число из входа можно повторить', async () => {
    const model = fakeModel([JSON.stringify({ summary: 'Мы теряем около 120 тысяч в месяц: менеджеры не успевают отвечать на заявки с сайта. Нужно, чтобы ответ уходил сразу.' })]);
    const result = await briefSummary(BRIEF, { providers: [model] });
    expect(result.provider).toBe('gigachat');
  });

  it('запреты по словам', () => {
    expect(forbiddenIn('Цена работ 100')).not.toBeNull();
    expect(forbiddenIn('окупится быстро')).not.toBeNull();
    expect(forbiddenIn('ценные клиенты уходят')).toBeNull();
    expect(forbiddenIn('совпадение 87%', true)).toBeNull();
    expect(forbiddenIn('Внедрим ИИ в отдел')).not.toBeNull();
    expect(plainText('Программа — «1С»')).toBe('Программа: 1С');
  });
});

describe('почему подходят команды', () => {
  it('без модели (LLM_PROVIDERS=mock) отвечает pick null и пустые пояснения', async () => {
    process.env.LLM_PROVIDERS = 'mock';
    const result = await teamReasons(MATCH);
    expect(MatchResponseSchema.safeParse(result).success).toBe(true);
    expect(result).toMatchObject({ pick: null, reasons: {}, provider: 'rules' });
  });

  it('пояснения только для переданных id, чужой pick отклоняется', async () => {
    const model = fakeModel([
      JSON.stringify({ pick: 'p-chuzhoy', reasons: [{ id: 'p-polden', reason: 'Делает помощников по заявкам для гостиниц.' }] }),
      JSON.stringify({
        pick: 'p-polden',
        reasons: [
          { id: 'p-polden', reason: 'Делает помощников по заявкам для гостиниц, похожий проект в отеле в Сочи.' },
          { id: 'p-uchet', reason: 'Связывает сайт и 1С, а у вас заявки нужно доводить до 1С.' },
          { id: 'p-lishniy', reason: 'Лишняя команда.' },
        ],
      }),
    ]);
    const result = await teamReasons(MATCH, { providers: [model] });
    expect(result.pick).toBe('p-polden');
    expect(Object.keys(result.reasons).sort()).toEqual(['p-polden', 'p-uchet']);
    expect(result.provider).toBe('gigachat');
  });

  it('цена и выдуманное число в пояснении дают пустой ответ', async () => {
    const model = fakeModel([
      JSON.stringify({ pick: 'p-polden', reasons: [{ id: 'p-polden', reason: 'Сделает за 2 недели.' }] }),
      JSON.stringify({ pick: 'p-polden', reasons: [{ id: 'p-polden', reason: 'Цена ниже рынка.' }] }),
    ]);
    const result = await teamReasons(MATCH, { providers: [model] });
    expect(result).toMatchObject({ pick: null, reasons: {}, provider: 'rules' });
  });
});
