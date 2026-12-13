import { beforeEach, describe, expect, it } from 'vitest';
import { PhraseParseSchema, type DiagnosticFacts } from '../../contracts';
import { applyAnswer, nextQuestion } from '../../core/diagnostic';
import { passportsOf, reputationOf } from '../../core/reputation';
import { transition } from '../../core/request';
import { clearLLMCache, clearLlmLog, extractJson, generateJson, llmLog, setCacheOnly } from '../../llm';
import type { LLMProvider } from '../../llm/types';
import { seed } from '../../seed';
import { events, getSession, getTask, putSession, putTask, resetSession, track } from '../../store';
import { mockParse, numbersIn, parsePhrase, writeTaskText } from '../diagnostic';
import { draftOfferText, openRequest, passportForRequest, templateOfferText } from '../request';
import { answerFor } from '../../lib/answers';
import { applyEdit, buildTaskCard, cardView, effectFor, mainSolution, matchesForTask, plainTaskText, sanitizeFacts } from '../task';

const fake = (name: string, replies: (string | Error)[]): LLMProvider & { calls: number; seen: string[] } => {
  const provider = {
    name,
    calls: 0,
    seen: [] as string[],
    isConfigured: () => true,
    async complete(request: { user: string }) {
      const reply = replies[Math.min(provider.calls, replies.length - 1)];
      provider.calls += 1;
      provider.seen.push(request.user);
      if (reply instanceof Error) throw reply;
      return reply;
    },
  };
  return provider;
};

const scenarioOf = (id: string) => seed.demoScenarios.find((item) => item.id === id)!;
const plant = scenarioOf('demo-plant');
const goodParse = JSON.stringify(mockParse(plant.phrase, seed.solutions));
const base = { node: 'phrase_parse', version: 'test', system: 's', user: plant.phrase, schema: PhraseParseSchema, fallback: () => mockParse(plant.phrase, seed.solutions) };

beforeEach(() => {
  clearLLMCache();
  clearLlmLog();
  setCacheOnly(false);
});

describe('слой модели', () => {
  it('достаёт JSON из ответа с оградой и пояснениями', () => {
    expect(extractJson('Вот ответ:\n```json\n{"a": 1}\n```')).toEqual({ a: 1 });
    expect(() => extractJson('нет объекта')).toThrow();
  });

  it('без провайдеров отдаёт шаблон с пометкой template', async () => {
    const result = await generateJson({ ...base, providers: [] });
    expect(result.provider).toBe('template');
    expect(result.attempts).toBe(0);
    expect(result.data.solution_main).toBe('quality-vision');
    expect(llmLog().at(-1)).toMatchObject({ provider: 'template', error: 'нет настроенных провайдеров' });
  });

  it('повторяет запрос один раз, если ответ не прошёл схему', async () => {
    const provider = fake('yandex', ['{"understood": "да"}', goodParse]);
    const result = await generateJson({ ...base, providers: [provider] });
    expect(result.provider).toBe('yandex');
    expect(provider.calls).toBe(2);
    expect(llmLog().map((entry) => entry.schema_ok)).toEqual([false, true]);
  });

  it('при сбое сети сразу идёт к запасному провайдеру, без повтора', async () => {
    const primary = fake('yandex', [new Error('Yandex 429: квота')]);
    const backup = fake('gigachat', [goodParse]);
    const result = await generateJson({ ...base, providers: [primary, backup] });
    expect(result.provider).toBe('gigachat');
    expect(primary.calls).toBe(1);
  });

  it('кэш различает системный промпт: ответ для другой роли или отрасли из кэша не берётся', async () => {
    await generateJson({ ...base, providers: [fake('yandex', [goodParse])] });
    const other = fake('yandex', [goodParse]);
    const result = await generateJson({ ...base, system: 'другая роль', providers: [other] });
    expect(result.provider).toBe('yandex');
    expect(other.calls).toBe(1);
  });

  it('повтор той же фразы отдаётся из кэша: регистр и пробелы не важны', async () => {
    await generateJson({ ...base, providers: [fake('yandex', [goodParse])] });
    const second = fake('yandex', [goodParse]);
    const result = await generateJson({ ...base, user: `  ${plant.phrase.toUpperCase()}  `, providers: [second] });
    expect(result.provider).toBe('cache');
    expect(second.calls).toBe(0);
  });

  it('выключенный провайдер сильнее кэша: на показе отказа отвечает запасная модель', async () => {
    await generateJson({ ...base, providers: [fake('yandex', [goodParse])] });
    const backup = fake('gigachat', [goodParse]);
    const result = await generateJson({ ...base, providers: [fake('yandex', [goodParse]), backup], disabled: ['yandex'] });
    expect(result.provider).toBe('gigachat');
    expect(backup.calls).toBe(1);
  });

  it('ответ, отклонённый проверкой смысла, не кэшируется: модель получает причину и одну попытку', async () => {
    const check = (data: { solution_main: string }) => (data.solution_main === 'quality-vision' ? 'не тот тип решения' : null);
    const stubborn = fake('yandex', [goodParse]);
    const rejected = await generateJson({ ...base, check, providers: [stubborn] });
    expect(rejected.provider).toBe('template');
    expect(stubborn.calls).toBe(2);
    expect(stubborn.seen[1]).toContain('не тот тип решения');
    expect(llmLog().at(-2)?.error).toBe('проверка: не тот тип решения');
    const fresh = fake('yandex', [goodParse]);
    expect((await generateJson({ ...base, providers: [fresh] })).provider).toBe('yandex');
    expect(fresh.calls).toBe(1);
  });

  it('ввод с пометкой cache: false в кэш не попадает, рубильник только кэш не вызывает модель', async () => {
    await generateJson({ ...base, cache: false, providers: [fake('yandex', [goodParse])] });
    const failed = await generateJson({ ...base, cache: false, providers: [fake('yandex', [new Error('сеть')])] });
    expect(failed.provider).toBe('template');
    setCacheOnly(true);
    const provider = fake('yandex', [goodParse]);
    expect((await generateJson({ ...base, providers: [provider] })).provider).toBe('template');
    expect(provider.calls).toBe(0);
  });
});

describe('очередь к модели', () => {
  /** Провайдер с одним потоком, который отвечает только по команде */
  const gated = () => {
    const gates: (() => void)[] = [];
    const provider = {
      name: 'gigachat',
      calls: 0,
      isConfigured: () => true,
      complete: () => {
        provider.calls += 1;
        return new Promise<string>((resolve) => gates.push(() => resolve(goodParse)));
      },
    };
    return { provider, open: () => gates.splice(0).forEach((go) => go()) };
  };
  const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

  it('четвёртый ждущий сразу получает ответ без модели и не тратит попытку', async () => {
    process.env.LLM_QUEUE_MAX = '3';
    process.env.LLM_CALL_MS_GIGACHAT = '100';
    const { provider, open } = gated();
    const runs = [0, 1, 2, 3].map((i) => generateJson({ ...base, user: `${plant.phrase} ${i}`, cache: false, providers: [provider] }));
    await tick();
    const started = Date.now();
    const extra = await generateJson({ ...base, user: `${plant.phrase} 4`, cache: false, providers: [provider] });
    expect(Date.now() - started).toBeLessThan(200);
    expect(extra.provider).toBe('template');
    expect(extra.attempts).toBe(0);
    expect(llmLog().some((entry) => entry.error === 'очередь к модели полна')).toBe(true);
    for (let i = 0; i < 4; i += 1) {
      open();
      await tick();
    }
    const done = await Promise.all(runs);
    expect(done.map((item) => item.provider)).toEqual(['gigachat', 'gigachat', 'gigachat', 'gigachat']);
    expect(provider.calls).toBe(4);
    delete process.env.LLM_QUEUE_MAX;
    delete process.env.LLM_CALL_MS_GIGACHAT;
  });

  it('в очередь не встаёт тот, кто не успеет дождаться ответа за свой бюджет', async () => {
    process.env.LLM_CALL_MS_GIGACHAT = '9000';
    const { provider, open } = gated();
    const first = generateJson({ ...base, user: `${plant.phrase} x`, cache: false, providers: [provider] });
    await tick();
    const started = Date.now();
    const late = await generateJson({ ...base, user: `${plant.phrase} y`, cache: false, providers: [provider] });
    expect(Date.now() - started).toBeLessThan(200);
    expect(late.provider).toBe('template');
    expect(late.attempts).toBe(0);
    open();
    expect((await first).provider).toBe('gigachat');
    delete process.env.LLM_CALL_MS_GIGACHAT;
  });

  it('ушедший клиент освобождает место в очереди, модель для него не зовётся', async () => {
    const { provider, open } = gated();
    const first = generateJson({ ...base, user: `${plant.phrase} a`, cache: false, providers: [provider] });
    const ctl = new AbortController();
    const gone = generateJson({ ...base, user: `${plant.phrase} b`, cache: false, providers: [provider], signal: ctl.signal });
    await tick();
    ctl.abort();
    const left = await gone;
    expect(left.provider).toBe('template');
    expect(left.attempts).toBe(0);
    open();
    expect((await first).provider).toBe('gigachat');
    expect(provider.calls).toBe(1);
  });
});

describe('разбор фразы', () => {
  it('маскирует личные данные до модели: провайдер видит заглушку вместо почты', async () => {
    const provider = fake('yandex', [goodParse]);
    const result = await parsePhrase(
      { phrase: `${plant.phrase} Пишите технологу на otk@example.ru`, role: 'operations', industry: seed.industries[0] },
      seed.solutions,
      { providers: [provider] },
    );
    expect(result.hidden).toBe(1);
    expect(provider.seen[0]).toContain('[почта]');
    expect(provider.seen[0]).not.toContain('otk@example.ru');
    expect(result.facts?.budget_rub).toBe(2_000_000);
    expect(result.facts?.sources.kpi_baseline?.evidence).toBe('3%');
  });

  it('желание внедрить ИИ без процесса и приветствие не становятся ТЗ', async () => {
    for (const phrase of ['привет, что вы умеете?', 'Хотим внедрить искусственный интеллект, чтобы не отставать от конкурентов']) {
      const result = await parsePhrase({ phrase, role: 'operations', industry: null }, seed.solutions, { providers: [] });
      expect(result.understood).toBe(false);
      expect(result.facts).toBeNull();
    }
  });

  it('выдуманный моделью бюджет без цитаты в ТЗ не попадает', async () => {
    const hotel = scenarioOf('demo-hotel');
    const invented = { ...mockParse(hotel.phrase, seed.solutions), budget_known: true, budget_rub: 900_000, budget_quote: 'бюджет почти миллион' };
    const result = await parsePhrase({ phrase: hotel.phrase, role: 'commercial', industry: null }, seed.solutions, { providers: [fake('yandex', [JSON.stringify(invented)])] });
    expect(result.provider).toBe('yandex');
    expect(result.facts?.budget_rub).toBeNull();
    expect(result.facts?.hours_per_week).toBe(30);
  });

  it('разбор без модели достаёт из фразы бюджет, срок, потери и показатель', () => {
    const parsed = mockParse(plant.phrase, seed.solutions);
    expect(parsed).toMatchObject({ solution_main: 'quality-vision', kpi_baseline: 3, error_cost_month_rub: 400_000, budget_rub: 2_000_000, deadline_weeks: 16, people: 2 });
    const calls = mockParse(scenarioOf('demo-calls').phrase, seed.solutions);
    expect(calls).toMatchObject({ solution_main: 'call-analytics', hours_per_week: 10, kpi_baseline: 10, budget_rub: 300_000, deadline_weeks: 8, people: 6 });
  });

  it('ключевое слово считается с начала слова, число берётся только рядом со своим опорным словом', () => {
    const parse = (phrase: string, industry: string | null = null) => mockParse(phrase, seed.solutions, industry);
    // Тип задачи: подстрока внутри чужого слова не срабатывает
    expect(parse('Нужен прогноз поломок станков, простои стоят 800 тыс в месяц').solution_main).toBe('equipment-monitoring');
    expect(parse('Распечатываем накладные и вводим их руками').solution_main).toBe('docs-recognition');
    expect(parse('Заказчики не платят вовремя, дебиторка растёт').solution_main).toBe('receivables');
    expect(parse('хотим компьютерное зрение на линию упаковки').solution_main).toBe('quality-vision');
    expect(parse('Хотим дроны, чтобы облетать 12 тысяч гектаров пшеницы и находить очаги сорняков', 'agro').solution_main).toBe('field-monitoring');
    // Оборот не становится потерями, желаемое снижение не становится текущим значением
    expect(parse('Оборот 30 млн в месяц, а заявки теряются в мессенджерах').error_cost_known).toBe(false);
    expect(parse('Хотим снизить брак на 50%, сейчас контролёры пропускают около 4%')).toMatchObject({ baseline_known: true, kpi_baseline: 4 });
    expect(parse('Хотим отвечать на заявки за 5 минут, сейчас гости ждут ответа по часу').baseline_known).toBe(false);
    expect(parse('За 3 месяца потеряли двух клиентов из-за потерянных заявок').deadline_known).toBe(false);
    expect(parse('На отчёт по первичке уходит 5 рабочих дней').people_known).toBe(false);
    // Часы простоя станка это показатель, а не труд людей
    expect(parse('Пресс встаёт внезапно: 40 часов в месяц простоя и около 900 тысяч в месяц потерь')).toMatchObject({
      solution_main: 'equipment-monitoring',
      hours_known: false,
      kpi_baseline: 40,
      error_cost_month_rub: 900_000,
    });
    // Приветствие не становится описанием задачи, точка в числе не рвёт предложение
    const greeted = parse('Добрый день! Заявки из WhatsApp теряются, отвечаем через 40 минут. Бюджет до 1.5 млн, нужно за полгода');
    expect(greeted).toMatchObject({ process: 'Заявки из WhatsApp теряются, отвечаем через 40 минут', kpi_baseline: 40, budget_rub: 1_500_000, deadline_weeks: 26 });
  });

  it('узнаёт тип решения по словарю каталога для всех сценариев', () => {
    for (const scenario of seed.demoScenarios) {
      expect(mockParse(scenario.phrase, seed.solutions).solution_main).toBe(scenario.expected.solution_id);
    }
  });
});

async function cardFor(id: string) {
  const scenario = scenarioOf(id);
  const parsed = await parsePhrase({ phrase: scenario.phrase, role: scenario.role, industry: null }, seed.solutions, { providers: [] });
  let facts = parsed.facts!;
  const solution = mainSolution(facts, seed.solutions);
  let asked = 0;
  for (let question = nextQuestion(facts, solution); question; question = nextQuestion(facts, solution)) {
    facts = applyAnswer(facts, question, scenario.answers.find((item) => item.question_id === question?.id)!.labels);
    asked += 1;
  }
  const ctx = { id: `t-${id}`, session_id: 's1', role: scenario.role, industry_id: scenario.industry_id, channel: scenario.channel, company_label: scenario.company_label };
  const task = buildTaskCard(facts, plainTaskText(facts, solution), 'template', seed.solutions, ctx);
  return { scenario, task, view: cardView(task, seed.solutions), solution, asked };
}

describe('экономический эффект в ТЗ и в предложении', () => {
  it('ТЗ завода показывает эффект в рублях и окупаемость от бюджета заказчика', async () => {
    const { task, view } = await cardFor('demo-plant');
    expect(task.kpi).toMatchObject({ baseline: 3, target: 1.2 });
    expect(view.effect).toMatchObject({ basis: 'target', share_pct: 60, direct_month_rub: 240_000, month_rub: 298_000, payback_range: null });
    expect(view.effect.payback_months).toBe(Math.round((task.facts.budget_rub! / 298_000) * 2) / 2);
    expect(view.effect.measure).toContain(task.kpi.metric);
  });

  it('предложение со слабой целью даёт меньший эффект: окупаемость считается от цены исполнителя', async () => {
    const { task, solution } = await cardFor('demo-plant');
    const weak = effectFor(task, solution, 2, 900_000);
    expect(weak).toMatchObject({ share_pct: 33, direct_month_rub: 133_000, month_rub: 165_000, payback_months: 5.5 });
    const strong = effectFor(task, solution, 1.2, 900_000);
    expect(strong.month_rub!).toBeGreaterThan(weak.month_rub!);
    expect(strong.payback_months!).toBeLessThan(weak.payback_months!);
  });

  it('без бюджета окупаемость показана вилкой по ориентиру цены, без цифр масштаба её нет', async () => {
    const { task, solution } = await cardFor('demo-plant');
    const open = effectFor(task, solution, task.kpi.target, null);
    expect(open.payback_months).toBeNull();
    expect(open.payback_range).toEqual({ min: 2, max: 8.5 });
    const { view } = await cardFor('demo-clinic');
    expect(view.effect).toMatchObject({ basis: 'typical', month_rub: null, payback_months: null, payback_range: null });
  });

  it('бюджет ниже ориентира цены в окупаемость не идёт: остаётся вилка по цене работ', async () => {
    const { task } = await cardFor('demo-plant');
    const cheap = cardView({ ...task, facts: { ...task.facts, budget_rub: 300_000 } }, seed.solutions);
    expect(cheap.budget_fit).toBe('below');
    expect(cheap.effect.payback_months).toBeNull();
    expect(cheap.effect.payback_range).toEqual({ min: 2, max: 8.5 });
  });
});

describe('страницы-ответы для ассистентов и поиска', () => {
  it('на каждую задачу каталога собирается ответ с эффектом, ценой и способом проверки', () => {
    for (const solution of seed.solutions) {
      const answer = answerFor(solution, seed.industries, seed.performers, seed.passports);
      const text = [answer.question, answer.short, answer.industries, ...answer.faq.flatMap((item) => [item.q, item.a])].join(' ');
      expect(text).not.toMatch(/undefined|NaN|null/);
      expect(answer.faq).toHaveLength(5);
      expect(answer.short).toContain(`${solution.kpi.target_change_pct}%`);
      expect(answer.performers).toBeGreaterThan(0);
    }
  });
});

describe('сквозной путь на разборе без модели', () => {
  it('главный сценарий: от жалобы завода до записи в портфолио исполнителя', async () => {
    const { task, view, asked } = await cardFor('demo-plant');
    expect(asked).toBe(1);
    expect(view.potential.loss_month_rub).toBe(497_000);
    expect(view.quality_score).toBe(6);
    expect(view.verdict).toBe('ready');
    expect(view.budget_fit).toBe('within');
    expect(view.budget_text).toContain('цену назовёт исполнитель');
    expect(task.kpi).toMatchObject({ baseline: 3, target: 1.2 });

    const matches = matchesForTask(task, seed.performers, seed.passports);
    expect(matches.filter((match) => match.mentor_id == null).map((match) => match.performer_id)).toEqual(['p-zavod', 'p-kontur', 'p-pole']);
    const pick = matches.find((match) => match.performer_id === 'p-kontur')!;
    const performer = seed.performers.find((item) => item.id === pick.performer_id)!;

    let request = openRequest(task, pick, { id: 'r1', session_id: 's1' });
    const text = await draftOfferText(task, performer, seed.solutions, { providers: [] });
    expect(text.drafted_by).toBe('template');
    request = transition(request, 'offer', 'performer', { offer: { price_rub: 1_600_000, weeks: 12, text: text.text, drafted_by: text.drafted_by } });
    request = transition(request, 'accept', 'customer');
    request = transition(request, 'complete', 'customer', { result: { outcome: 'full', kpi_fact: 1.1, note: null } });

    const passport = passportForRequest(request, task, seed.industries, seed.passports, 'pp-new')!;
    expect(passport).toMatchObject({ outcome: 'full', client_public: 'Промышленность, Краснодарский край', client_consent: false, sum_rub: 1_600_000 });
    const before = reputationOf(passportsOf('p-kontur', seed.passports));
    const after = reputationOf(passportsOf('p-kontur', [...seed.passports, passport]));
    expect([before.projects, after.projects]).toEqual([2, 3]);
    expect(after.goals_reached).toBe(before.goals_reached + 1);
  });

  it('гостиница: фраза закрывает три вопроса из шести, ТЗ готово', async () => {
    const { view, task, asked } = await cardFor('demo-hotel');
    expect(asked).toBe(3);
    expect(view).toMatchObject({ quality_score: 6, verdict: 'ready', budget_fit: 'within' });
    expect(task.kpi).toMatchObject({ baseline: 45, target: 14 });
    expect(matchesForTask(task, seed.performers, seed.passports)[0].performer_id).toBe('p-polden');
  });

  it('готовая задача: заказчик с речевой аналитикой отвечает на один вопрос и сразу видит исполнителей', async () => {
    const { view, task, asked } = await cardFor('demo-calls');
    expect(asked).toBe(1);
    expect(view.verdict).toBe('ready');
    expect(task.facts).toMatchObject({ budget_rub: 300_000, deadline_weeks: 8, systems: ['Телефония', 'Битрикс24'] });
    expect(matchesForTask(task, seed.performers, seed.passports)[0].performer_id).toBe('p-signal');
  });

  it('сырая задача: закрыт один пункт из шести, ТЗ ведёт на консультацию Ассоциации', async () => {
    const { view } = await cardFor('demo-clinic');
    expect(view.quality_score).toBe(1);
    expect(view.verdict).toBe('it_diagnostics');
    expect(view.missing.map((item) => item.key)).toEqual(['has_numbers', 'kpi_measurable', 'data_named', 'budget_named', 'deadline_named']);
    expect(view.potential.loss_month_rub).toBeNull();
  });
});

describe('ТЗ после правки и чистка ввода', () => {
  it('вписанный бюджет закрывает пункт проверки, версия растёт, текст остаётся без чисел', async () => {
    const { task } = await cardFor('demo-clinic');
    const withModelText = { ...task, summary: 'Теряем 100 000 рублей в месяц.', text_by: 'yandex' };
    const edited = applyEdit(withModelText, 'budget_rub', 400_000, 'заказчик', seed.solutions);
    const view = cardView(edited, seed.solutions);
    expect(edited.version).toBe(2);
    expect(edited.text_by).toBe('template');
    expect(numbersIn(edited.summary)).toEqual([]);
    expect(view.quality.budget_named).toBe(true);
    expect(view.budget_fit).toBe('within');
    expect(edited.facts.sources.budget_rub).toEqual({ source: 'edited', evidence: 'Поправил заказчик' });
  });

  it('правка держит число в границах и убирает заголовок с устаревшим числом', async () => {
    const { task } = await cardFor('demo-hotel');
    const edited = applyEdit({ ...task, title: '30 часов на заявки гостей' }, 'hours_per_week', 100_000_000, 'заказчик', seed.solutions);
    expect(edited.facts.hours_per_week).toBe(2_000);
    expect(edited.title).not.toContain('30');
    const kept = applyEdit({ ...task, title: 'Заявки гостей в мессенджерах' }, 'kpi_baseline', 60, 'сотрудник', seed.solutions);
    expect(kept.title).toBe('Заявки гостей в мессенджерах');
    expect(kept.kpi).toMatchObject({ baseline: 60, target: 18 });
  });

  it('факты из браузера чистятся: тексты маскируются и режутся, чужие системы и нули отбрасываются', async () => {
    const { task, solution } = await cardFor('demo-plant');
    const dirty: DiagnosticFacts = {
      ...task.facts,
      process: `Звоните Ивану +7 918 123-45-67 ${'я'.repeat(160)} petrov@example.ru и ещё текст`,
      systems: ['1С', 'Чужая система'],
      hours_per_week: 99_999,
      kpi_baseline: 0,
      budget_rub: 0,
      sources: { ...task.facts.sources, hours_per_week: { source: 'answer', evidence: 'почта ivan@example.ru' } },
    };
    const cleaned = sanitizeFacts(dirty, seed.solutions)!;
    expect(cleaned.process).toContain('[телефон]');
    expect(cleaned.process).not.toContain('petrov');
    expect(cleaned.process.length).toBeLessThanOrEqual(200);
    expect(cleaned.systems).toEqual(['1С']);
    expect(cleaned.hours_per_week).toBe(2_000);
    expect(cleaned.kpi_baseline).toBeNull();
    expect(cleaned.budget_rub).toBeNull();
    // Процент больше ста, бюджет в один рубль и срок в долю недели считаются опечаткой
    const absurd = sanitizeFacts({ ...task.facts, kpi_baseline: 500, budget_rub: 1, deadline_weeks: 0.001 }, seed.solutions)!;
    expect(absurd.kpi_baseline).toBe(100);
    expect(absurd.budget_rub).toBeNull();
    expect(absurd.deadline_weeks).toBeNull();
    expect(cleaned.sources.hours_per_week?.evidence).toBe('почта [почта]');
    expect(sanitizeFacts({ ...dirty, solution_ids: ['выдуманный'] }, seed.solutions)).toBeNull();
    expect(plainTaskText({ ...task.facts, pain: '' }, solution).summary.startsWith('.')).toBe(false);
  });

  it('сброс своей сессии стирает ТЗ, а журнал событий и метки входа оставляет', async () => {
    const { task } = await cardFor('demo-hotel');
    putSession({ id: 's-reset', created_at: new Date().toISOString(), role: 'operations', channel: 'partner', entry: 'catalog_route', persona: 'customer' });
    putTask({ ...task, id: 't-reset', session_id: 's-reset' });
    track({ id: 'e-reset', at: new Date().toISOString(), session_id: 's-reset', type: 'card_ready', role: 'operations', industry_id: null, channel: 'partner', entry: 'catalog_route', origin: 'live' });
    resetSession('s-reset');
    expect(getTask('t-reset')).toBeFalsy();
    expect(events().some((event) => event.session_id === 's-reset')).toBe(true);
    expect(getSession('s-reset')?.channel).toBe('partner');
  });
});

describe('тексты модели под контролем', () => {
  it('число, которого не было на входе, заменяет весь текст ТЗ шаблоном', async () => {
    const { task, solution, view } = await cardFor('demo-plant');
    const invented = JSON.stringify({ title: 'Брак на линии', summary: 'Вы теряете 999 000 рублей в месяц', kpi_wording: 'Снизить долю брака' });
    const result = await writeTaskText(task.facts, solution, view, 'operations', { providers: [fake('yandex', [invented])] });
    expect(result.provider).toBe('template');
    expect(result.text.summary).not.toContain('999');
  });

  it('текст с числами из входа, с целью показателя и с названием 1С принимается', async () => {
    const { task, solution, view } = await cardFor('demo-plant');
    const honest = JSON.stringify({
      title: 'Контроль брака на линии розлива',
      summary: 'Проблема обходится в 497 000 рублей в месяц, учёт ведётся в 1С. Бюджет до 2 000 000.',
      kpi_wording: 'Снизить долю пропущенного брака с 3 до 1,2%',
    });
    const result = await writeTaskText(task.facts, solution, view, 'operations', { providers: [fake('yandex', [honest])] });
    expect(result.provider).toBe('yandex');
    expect(result.attempts).toBe(1);
  });

  it('в отклике модель не называет цену: текст с числом заменяется шаблоном', async () => {
    const { task, solution } = await cardFor('demo-plant');
    const performer = seed.performers.find((item) => item.id === 'p-zavod')!;
    const priced = JSON.stringify({ summary: 'Сделаем за 900 000 рублей.', needs_from_client: 'Доступ к линии', tech_line: 'Камеры на линии' });
    const bad = await draftOfferText(task, performer, seed.solutions, { providers: [fake('yandex', [priced])] });
    expect(bad.drafted_by).toBe('template');
    expect(bad.text).toEqual(templateOfferText(task, performer, solution));

    const clean = JSON.stringify({ summary: 'Поставим камеру над линией и научим её отличать брак.', needs_from_client: 'Доступ к линии; выгрузка из 1С', tech_line: 'Камеры на линии, 1С' });
    const good = await draftOfferText(task, performer, seed.solutions, { providers: [fake('yandex', [clean])] });
    expect(good.drafted_by).toBe('yandex');
  });

  it('разбирает числа с пробелами между разрядами', () => {
    expect(numbersIn('от 65 000 ₽ до 114 000 ₽ за 2,4 мес.')).toEqual([65000, 114000, 2.4]);
  });
});
