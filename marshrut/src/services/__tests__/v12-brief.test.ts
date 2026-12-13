import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BriefInputSchema, BriefResponseSchema, MatchBodySchema, MatchResponseSchema } from '../../contracts/v12';
import { clearLLMCache } from '../../llm';
import type { LLMProvider } from '../../llm/types';
import { briefSummary, checkedPick, forbiddenIn, foreignNames, plainText, projectRank, properNames, teamReasons, withoutKnownMoney } from '../v12-brief';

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

const fakeModel = (replies: string[], name = 'gigachat'): LLMProvider & { seen: string[] } => {
  const seen: string[] = [];
  let i = 0;
  return { name, seen, isConfigured: () => true, complete: async (request) => (seen.push(request.user), replies[Math.min(i++, replies.length - 1)]) };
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
    expect(result).toMatchObject({ summary: null, insights: [], questions: [], provider: 'rules' });
  });

  it('наблюдения и вопросы отбираются поштучно, подпись называет DeepSeek', async () => {
    const summary = 'Менеджеры гостиницы в Анапе не успевают отвечать на заявки с сайта, и гости уходят. Нам нужно, чтобы каждая заявка получала ответ сразу и попадала в 1С.';
    const model = fakeModel(
      [
        JSON.stringify({
          summary,
          insights: [
            'Заявки идут с сайта и по телефону: начните с сайта, там заявку проще передать в 1С.',
            'Вы теряете 300 тысяч в месяц.',
            'Проект окупится за полгода.',
            'Решение примет руководитель гостиницы — подключите его к первому разговору.',
            'Четвёртое наблюдение лишнее, но проходит проверки.',
          ],
          questions: ['Сколько будет стоить связка сайта и 1С и какой срок запуска?', 'Вы гарантируете рост продаж?', 'Кто будет поддерживать решение после запуска?'],
        }),
      ],
      'deepseek',
    );
    const result = await briefSummary(BRIEF, { providers: [model] });
    expect(BriefResponseSchema.safeParse(result).success).toBe(true);
    expect(result.provider).toBe('deepseek');
    expect(result.insights).toEqual([
      'Заявки идут с сайта и по телефону: начните с сайта, там заявку проще передать в 1С.',
      'Решение примет руководитель гостиницы: подключите его к первому разговору.',
      'Четвёртое наблюдение лишнее, но проходит проверки.',
    ]);
    expect(result.questions).toEqual(['Сколько будет стоить связка сайта и 1С и какой срок запуска?', 'Кто будет поддерживать решение после запуска?']);
  });

  it('постановка для исполнителя принимается целиком, диапазон чисел остаётся диапазоном', async () => {
    const summary = 'Менеджеры не успевают отвечать на заявки с сайта, и мы теряем гостей. Нужно, чтобы каждая заявка получала ответ.';
    const spec = {
      now: 'Заявки приходят с сайта и по телефону, менеджеры отвечают вручную и не успевают.',
      need: 'Заявка с сайта получает ответ сразу — менеджер подключается к готовой заявке.',
      done: 'Заявки с сайта не остаются без ответа.',
    };
    const good = await briefSummary(BRIEF, { providers: [fakeModel([JSON.stringify({ summary, insights: [], questions: [], spec })], 'deepseek')] });
    expect(BriefResponseSchema.safeParse(good).success).toBe(true);
    expect(good.spec).toEqual({ ...spec, need: 'Заявка с сайта получает ответ сразу: менеджер подключается к готовой заявке.' });
    expect(plainText('У вас 5–20 птичников — начните с одного')).toBe('У вас 5-20 птичников: начните с одного');
  });

  it('постановка с выдуманным числом, сроком или пустой строкой не показывается, суть остаётся', async () => {
    const summary = 'Менеджеры не успевают отвечать на заявки с сайта, и мы теряем гостей. Нужно, чтобы каждая заявка получала ответ.';
    const base = { now: 'Заявки приходят с сайта и по телефону, менеджеры отвечают вручную.', need: 'Заявка с сайта получает ответ сразу.', done: 'Заявки не остаются без ответа.' };
    for (const spec of [{ ...base, done: 'Время ответа падает до 3 минут.' }, { ...base, need: 'Запуск за 2 недели, заявки получают ответ сразу.' }, { ...base, now: '' }, null]) {
      clearLLMCache();
      const result = await briefSummary(BRIEF, { providers: [fakeModel([JSON.stringify({ summary, insights: [], questions: [], spec })])] });
      expect(result.summary).toBe(summary);
      expect(result.spec).toBeNull();
    }
  });

  it('ответ без списков принимается: списки пустые', async () => {
    const summary = 'Менеджеры гостиницы в Анапе не успевают отвечать на заявки с сайта, и гости уходят. Нам нужно, чтобы каждая заявка получала ответ сразу.';
    const result = await briefSummary(BRIEF, { providers: [fakeModel([JSON.stringify({ summary })])] });
    expect(result).toMatchObject({ summary, insights: [], questions: [] });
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

  it('потери из входа с рублями не отклоняют суть, чужая сумма в рублях отклоняет', async () => {
    const model = fakeModel([JSON.stringify({ summary: 'Мы теряем около 120 тысяч рублей в месяц: менеджеры не успевают отвечать на заявки с сайта. Нужно, чтобы ответ уходил сразу.' })]);
    expect((await briefSummary(BRIEF, { providers: [model] })).provider).toBe('gigachat');
    expect(withoutKnownMoney('работа стоит 500 тысяч рублей', new Set([120]))).toContain('руб');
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

  it('совет начать с команды проверяет код: при слабых проектах совет переходит к команде с достигнутой целью', async () => {
    const full = 'Отель в Сочи: ответ на заявки. Время ответа: было 40 мин, стало 5 мин, цель достигнута, такая же задача';
    const missed = 'Автосервис: ответ на заявки. Время ответа: было 30 мин, стало 28 мин, цель не достигнута, такая же задача';
    const partial = 'Салон: запись клиентов. Пропущенные звонки: было 20 %, стало 12 %, цель достигнута частично';
    expect([projectRank(full), projectRank(partial), projectRank(missed), projectRank(null)]).toEqual([4, 1, 0, 0]);
    const candidates = MatchBodySchema.parse({
      ...BRIEF,
      candidates: [
        { id: 'p-signal', name: 'Сигнал-Юг', about: 'Помощники по заявкам', project: `${missed} | ${partial}`, match: 59 },
        { id: 'p-polden', name: 'Студия Полдень', about: 'Помощники по заявкам для гостиниц', project: full, match: 87 },
      ],
    }).candidates;
    expect(checkedPick('p-signal', candidates)).toBe('p-polden');
    expect(checkedPick('p-polden', candidates)).toBe('p-polden');
    expect(checkedPick(null, candidates)).toBeNull();
  });

  it('пояснение о том, чего у команды нет, не проходит: модель получает причину и пишет, что ближе к делу', async () => {
    const model = fakeModel([
      JSON.stringify({ pick: 'p-polden', reasons: [{ id: 'p-polden', reason: 'Делает помощников по заявкам для гостиниц.' }, { id: 'p-uchet', reason: 'Опыта с гостиницами не видно, но связывает сайт и 1С.' }] }),
      JSON.stringify({ pick: 'p-polden', reasons: [{ id: 'p-polden', reason: 'Делает помощников по заявкам для гостиниц.' }, { id: 'p-uchet', reason: 'Связывает сайт и 1С, а у вас заявки нужно доводить до 1С.' }] }),
    ]);
    const result = await teamReasons(MATCH, { providers: [model] });
    expect(result.attempts).toBe(2);
    expect(model.seen[1]).toContain('чего у команды нет');
    expect(result.reasons['p-uchet']).toContain('Связывает сайт и 1С');
  });

  it('цена и выдуманное число в пояснении дают пустой ответ', async () => {
    const model = fakeModel([
      JSON.stringify({ pick: 'p-polden', reasons: [{ id: 'p-polden', reason: 'Сделает за 2 недели.' }] }),
      JSON.stringify({ pick: 'p-polden', reasons: [{ id: 'p-polden', reason: 'Цена ниже рынка.' }] }),
    ]);
    const result = await teamReasons(MATCH, { providers: [model] });
    expect(result).toMatchObject({ pick: null, reasons: {}, provider: 'rules' });
  });

  it('город из брифа в опыте команды: модель получает причину и исправляется', async () => {
    const model = fakeModel([
      JSON.stringify({ pick: 'p-polden', reasons: [{ id: 'p-polden', reason: 'Решали такую же задачу в Анапе для гостиницы.' }] }),
      JSON.stringify({ pick: 'p-polden', reasons: [{ id: 'p-polden', reason: 'Делали помощника по заявкам для отеля в Сочи.' }] }),
    ]);
    const result = await teamReasons(MATCH, { providers: [model] });
    expect(model.seen[1]).toContain('Анапе');
    expect(result.reasons).toEqual({ 'p-polden': 'Делали помощника по заявкам для отеля в Сочи.' });
  });

  it('после второй неудачи пояснение с чужим названием выбрасывается, остальные остаются', async () => {
    const twice = JSON.stringify({
      pick: 'p-polden',
      reasons: [
        { id: 'p-polden', reason: 'Решали такую же задачу в Анапе.' },
        { id: 'p-uchet', reason: 'Связывают сайт и 1С, а Вам нужно доводить заявки до учёта.' },
      ],
    });
    const result = await teamReasons(MATCH, { providers: [fakeModel([twice, twice])] });
    expect(result.pick).toBe('p-polden');
    expect(result.reasons).toEqual({ 'p-uchet': 'Связывают сайт и 1С, а Вам нужно доводить заявки до учёта.' });
  });

  it('пояснение с ценой выбрасывается на повторе, остальные остаются и отвечает та же модель', async () => {
    const twice = JSON.stringify({
      pick: 'p-uchet',
      reasons: [
        { id: 'p-polden', reason: 'Возьмут недорого, цена у них ниже рынка.' },
        { id: 'p-uchet', reason: 'Связывают сайт и 1С, это близко к вашей задаче.' },
      ],
    });
    const result = await teamReasons(MATCH, { providers: [fakeModel([twice, twice])] });
    expect(result.provider).not.toBe('rules');
    expect(result.reasons).toEqual({ 'p-uchet': 'Связывают сайт и 1С, это близко к вашей задаче.' });
  });

  it('слова заказчика не роняют суть: агентство, цены на сайте, неделя без числа', () => {
    const said = 'Мы агентство недвижимости, каждый день обновляем цены на сайте вручную и разбираем почту неделю.';
    expect(forbiddenIn('Мы агентство недвижимости и вручную обновляем цены на сайте.', false, [], said, true)).toBeNull();
    expect(forbiddenIn('Почту разбирают неделю.', false, [], said, true)).toBeNull();
    expect(forbiddenIn('Цена внедрения будет невысокой.', false, [], said, true)).toContain('цена работ');
    expect(forbiddenIn('Стоимость подскажут команды.', false, [], 'Менеджеры не успевают отвечать.', true)).toContain('цена и бюджет');
    expect(forbiddenIn('Поможет агент по заявкам.')).toContain('агент');
  });

  it('срок и сумму из слов заказчика повторять можно, новые называть нельзя', () => {
    const said = 'Отвечаем на заявку через 2 дня, теряем двести тысяч в месяц.';
    expect(forbiddenIn('Сейчас отвечаем на заявку через 2 дня.', false, [], said)).toBeNull();
    expect(forbiddenIn('Можно ли запустить за две недели?', false, ['цена и бюджет', 'цена работ', 'слова о сроке'], said)).toContain('срок');
    expect(forbiddenIn('Каков срок запуска?', false, ['цена и бюджет', 'цена работ', 'слова о сроке'], said)).toBeNull();
    expect(forbiddenIn('Теряем три миллиона.', false, [], said)).toContain('сумма прописью');
  });

  it('название после двоеточия не считается, первое слово сверяется с названиями из брифа', () => {
    expect(foreignNames('Команда: Подключала сайт к учёту.', 'Учёт-Юг обмен сайта и 1С')).toEqual([]);
    expect(foreignNames('Анапа им знакома по похожему проекту.', 'Проект в Сочи', new Set(['анап']))).toEqual(['Анапа']);
    expect(foreignNames('Делали проект в Сочи.', 'Проект в Сочи', new Set(['анап']))).toEqual([]);
  });

  it('результат проекта в минутах сроком работ не считается, срок в днях и неделях считается', () => {
    expect(forbiddenIn('В похожем проекте гость получает ответ за 2 минуты.')).toBeNull();
    expect(forbiddenIn('Сделают за 10 дней.')).toContain('срок');
    expect(forbiddenIn('Запуск через 3 недели.')).toContain('срок');
  });

  it('названия: начало предложения и обращение на вы не считаются', () => {
    expect(properNames('Делали проект в Сочи. Вам подойдёт связка с Битрикс24 и Вашей 1С.')).toEqual(['Сочи', 'Битрикс24']);
  });
});
