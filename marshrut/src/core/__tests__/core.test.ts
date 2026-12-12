import { describe, expect, it } from 'vitest';
import type { DiagnosticFacts, EntryVariant, FunnelEvent, Offer, Passport, PhraseParse, Request, TaskCard } from '../../contracts';
import { seed } from '../../seed';
import { assessQuality, briefVerdict, budgetFit, missingItems, qualityScore } from '../brief';
import { applyAnswer, emptyFacts, factsFromPhrase, nextQuestion, progress, questionsFor, runningLoss, systemStem } from '../diagnostic';
import { buildFunnel, entryStats } from '../funnel';
import { findInn, isValidInn } from '../inn';
import { maskPersonal } from '../mask';
import { isReliable, pickCandidates, reliabilityFlags, reliabilityLines } from '../matching';
import { estimateEffect, estimatePotential, improvementShare, kpiTarget, lossPerMonth, paybackMonths } from '../potential';
import { canMentor, kpiAchievement, matchingReputation, passportsOf, reputationLine, reputationOf } from '../reputation';
import { RequestError, agreedTarget, availableActions, isFinal, passportFromRequest, transition } from '../request';

const solution = (id: string) => seed.solutions.find((item) => item.id === id)!;
const performer = (id: string) => seed.performers.find((item) => item.id === id)!;

describe('цена проблемы', () => {
  it('без единой цифры цены проблемы нет', () => {
    expect(lossPerMonth({ hours_per_week: null, hourly_cost_rub: null, error_cost_month_rub: null })).toBeNull();
  });

  it('две строки складываются: прямые потери и стоимость времени по часу из допущения', () => {
    const potential = estimatePotential({ hours_per_week: 50, hourly_cost_rub: null, error_cost_month_rub: 400_000 });
    expect(potential.time_cost_month_rub).toBe(97_000);
    expect(potential.direct_loss_month_rub).toBe(400_000);
    expect(potential.loss_month_rub).toBe(497_000);
    expect(potential.assumptions.join(' ')).toContain('допущение площадки');
  });

  it('цель показателя округляется: от десяти до целого, меньше до десятой', () => {
    expect(kpiTarget(45, 'decrease', 70)).toBe(14);
    expect(kpiTarget(3, 'decrease', 60)).toBe(1.2);
    expect(kpiTarget(20, 'increase', 25)).toBe(25);
  });
});

describe('экономический эффект', () => {
  it('доля улучшения считается от текущего значения и цели, без них берётся типичная из каталога', () => {
    expect(improvementShare(3, 1.2, 'decrease', 60)).toBeCloseTo(0.6);
    expect(improvementShare(10, 15, 'increase', 20)).toBeCloseTo(0.5);
    expect(improvementShare(null, null, 'decrease', 70)).toBeCloseTo(0.7);
    expect(improvementShare(40, null, 'decrease', 30)).toBeCloseTo(0.3);
  });

  it('цель хуже текущего значения эффекта не даёт, а доля не выходит за сто процентов', () => {
    expect(improvementShare(3, 5, 'decrease', 60)).toBe(0);
    expect(improvementShare(10, 40, 'increase', 20)).toBe(1);
  });

  it('эффект складывается из денег и времени в той же доле, что и улучшение показателя', () => {
    const effect = estimateEffect({ hours_per_week: 50, hourly_cost_rub: null, error_cost_month_rub: 400_000 }, 0.6);
    expect(effect).toMatchObject({ share_pct: 60, direct_month_rub: 240_000, hours_week: 30, time_month_rub: 58_000, month_rub: 298_000 });
  });

  it('без часов и потерь эффекта в рублях нет: площадка его не выдумывает', () => {
    const effect = estimateEffect({ hours_per_week: null, hourly_cost_rub: null, error_cost_month_rub: null }, 0.7);
    expect(effect).toMatchObject({ share_pct: 70, direct_month_rub: null, hours_week: null, time_month_rub: null, month_rub: null });
  });

  it('окупаемость считается с шагом полмесяца и только когда есть и вложения, и эффект', () => {
    expect(paybackMonths(2_000_000, 298_000)).toBe(6.5);
    expect(paybackMonths(100_000, 900_000)).toBe(0.5);
    expect(paybackMonths(null, 298_000)).toBeNull();
    expect(paybackMonths(2_000_000, 0)).toBeNull();
    expect(paybackMonths(2_000_000, null)).toBeNull();
  });
});

describe('проверка качества ТЗ', () => {
  const full: DiagnosticFacts = {
    ...emptyFacts('Контролёры пропускают брак на линии розлива', 'Возвраты от сетей', ['quality-vision']),
    hours_per_week: 50,
    error_cost_month_rub: 400_000,
    systems: ['1С'],
    kpi_baseline: 3,
    budget_rub: 2_000_000,
    deadline_weeks: 16,
  };

  it('шесть пунктов считает код, и каждый пустой пункт назван', () => {
    expect(qualityScore(assessQuality(full))).toBe(6);
    const thin = assessQuality({ ...full, kpi_baseline: null, budget_rub: null, systems: [] });
    expect(qualityScore(thin)).toBe(3);
    expect(missingItems(thin)).toEqual(['kpi_measurable', 'data_named', 'budget_named']);
  });

  it('вывод: от четырёх пунктов отправляем, три дописываем, меньше трёх ведём на консультацию', () => {
    const verdict = (patch: Partial<DiagnosticFacts>) => briefVerdict(assessQuality({ ...full, ...patch }));
    expect(verdict({})).toBe('ready');
    expect(verdict({ budget_rub: null, deadline_weeks: null })).toBe('ready');
    expect(verdict({ budget_rub: null, deadline_weeks: null, systems: [] })).toBe('need_details');
    expect(verdict({ budget_rub: null, deadline_weeks: null, systems: [], kpi_baseline: null })).toBe('it_diagnostics');
  });

  it('ТЗ ни о чём не уходит: без масштаба и без показателя четыре пункта не дают готовности', () => {
    const hollow = assessQuality({ ...full, hours_per_week: null, error_cost_month_rub: null, kpi_baseline: null });
    expect(qualityScore(hollow)).toBe(4);
    expect(briefVerdict(hollow)).toBe('need_details');
  });

  it('ноль часов, бюджет в один рубль и срок в долю недели пунктов не закрывают', () => {
    const fake = assessQuality({ ...full, hours_per_week: 0, error_cost_month_rub: 0, kpi_baseline: 0, budget_rub: 1, deadline_weeks: 0.001 });
    expect(missingItems(fake)).toEqual(['has_numbers', 'kpi_measurable', 'budget_named', 'deadline_named']);
  });

  it('бюджет сравнивается с ориентиром, цену площадка не назначает', () => {
    const range = solution('quality-vision').price_range_rub;
    expect(budgetFit(null, range)).toBe('unknown');
    expect(budgetFit(300_000, range)).toBe('below');
    expect(budgetFit(2_000_000, range)).toBe('within');
    expect(budgetFit(9_000_000, range)).toBe('above');
  });
});

describe('уточняющие вопросы', () => {
  const vision = solution('quality-vision');

  it('вопросов шесть, и среди них бюджет и срок', () => {
    expect(questionsFor(vision).map((question) => question.id)).toEqual(['hours', 'losses', 'systems', 'baseline', 'budget', 'deadline']);
  });

  it('отвеченный вопрос пропускается, ответ не знаю записывается допущением', () => {
    let facts = emptyFacts('Контроль брака на линии', 'Брак', ['quality-vision']);
    expect(nextQuestion(facts, vision)?.id).toBe('hours');
    facts = applyAnswer(facts, nextQuestion(facts, vision)!, ['Не знаю']);
    expect(facts.hours_per_week).toBeNull();
    expect(facts.sources.hours_per_week?.source).toBe('assumption');
    expect(nextQuestion(facts, vision)?.id).toBe('losses');
    expect(progress(facts, vision)).toEqual({ answered: 1, total: 6 });
  });

  it('несколько систем объединяются, бюджет и срок ложатся числом', () => {
    let facts = emptyFacts('Контроль брака на линии', 'Брак', ['quality-vision']);
    const byId = (id: string) => questionsFor(vision).find((question) => question.id === id)!;
    facts = applyAnswer(facts, byId('systems'), ['1С', 'Excel']);
    facts = applyAnswer(facts, byId('budget'), ['До 3 млн ₽']);
    facts = applyAnswer(facts, byId('deadline'), ['За квартал']);
    expect(facts.systems).toEqual(['1С', 'Excel']);
    expect(facts.budget_rub).toBe(3_000_000);
    expect(facts.deadline_weeks).toBe(13);
    expect(() => applyAnswer(facts, byId('budget'), ['нет такого'])).toThrow();
  });

  it('показатель в часах в неделю закрывает и вопрос о часах: дважды об одном не спрашиваем', () => {
    const calls = solution('call-analytics');
    expect(questionsFor(calls).map((question) => question.id)).toEqual(['losses', 'systems', 'baseline', 'budget', 'deadline']);
    const baseline = questionsFor(calls).find((question) => question.id === 'baseline')!;
    const facts = applyAnswer(emptyFacts('Звонки отдела продаж', 'Не слушаем', ['call-analytics']), baseline, [baseline.options[1].label]);
    expect(facts.hours_per_week).toBe(facts.kpi_baseline);
    expect(facts.sources.hours_per_week?.source).toBe('answer');
  });

  it('цена проблемы появляется после первого ответа с цифрой', () => {
    const facts = emptyFacts('Контроль брака на линии', 'Брак', ['quality-vision']);
    expect(runningLoss(facts)).toBeNull();
    expect(runningLoss({ ...facts, error_cost_month_rub: 400_400 })).toBe(400_000);
  });
});

describe('факты из фразы', () => {
  const phrase = 'Пропускаем около 3% брака, возвраты на 400 тысяч в месяц, учёт в 1С. Бюджет до 2 млн, результат нужен за 4 месяца.';
  const parse: PhraseParse = {
    understood: true,
    process: 'Контроль брака на линии',
    pain: 'Возвраты от сетей',
    solution_main: 'quality-vision',
    solution_alt: '',
    hours_known: true,
    hours_per_week: 80,
    hours_quote: 'восемьдесят часов',
    people_known: false,
    people: 0,
    people_quote: '',
    error_cost_known: true,
    error_cost_month_rub: 400_000,
    error_quote: '400 тысяч в месяц',
    baseline_known: true,
    kpi_baseline: 3,
    baseline_quote: '3%',
    budget_known: true,
    budget_rub: 2_000_000,
    budget_quote: 'Бюджет до 2 млн',
    deadline_known: true,
    deadline_weeks: 16,
    deadline_quote: 'за 4 месяца',
    systems: '1С, SCADA',
  };

  it('число принимается только с цитатой, которая есть во фразе', () => {
    const facts = factsFromPhrase(phrase, parse, seed.solutions)!;
    expect(facts.hours_per_week).toBeNull();
    expect(facts.error_cost_month_rub).toBe(400_000);
    expect(facts.kpi_baseline).toBe(3);
    expect(facts.budget_rub).toBe(2_000_000);
    expect(facts.deadline_weeks).toBe(16);
    expect(facts.sources.budget_rub).toEqual({ source: 'phrase', evidence: 'Бюджет до 2 млн' });
    // Исходная фраза хранится целиком: исполнитель читает слова заказчика, а не пересказ каталога
    expect(facts.source_phrase).toBe(phrase);
  });

  it('система принимается, только если она названа во фразе и есть в каталоге решения', () => {
    expect(factsFromPhrase(phrase, parse, seed.solutions)!.systems).toEqual(['1С']);
    expect(systemStem('Почта')).toBe('почт');
  });

  it('непонятая фраза и решение не из каталога не дают фактов', () => {
    expect(factsFromPhrase(phrase, { ...parse, understood: false }, seed.solutions)).toBeNull();
    expect(factsFromPhrase(phrase, { ...parse, solution_main: 'выдуманное' }, seed.solutions)).toBeNull();
  });
});

describe('проверка надёжности и подбор', () => {
  const task = { id: 't1', industry_id: 'manufacturing', systems: ['1С', 'Excel'], solution_ids: ['quality-vision'] };

  it('красные флаги названы словами, чистые реестры дают четыре строки для экрана', () => {
    const clean = performer('p-zavod').reliability!;
    expect(isReliable(clean)).toBe(true);
    expect(reliabilityLines(clean)).toHaveLength(4);
    expect(reliabilityLines(clean)[0]).toBe('Юрлицо или ИП работает 8 лет');
    expect(reliabilityFlags({ ...clean, registered_years: 0.5, enforcement_proceedings: 2 })).toEqual([
      'Юрлицу или ИП меньше года',
      'Исполнительные производства у приставов: 2',
    ]);
    expect(isReliable(null)).toBe(false);
  });

  it('в подборе три разные компании, пара стоит сразу за наставником', () => {
    const matches = pickCandidates(task, seed.performers, seed.passports);
    expect(matches.map((match) => match.performer_id)).toEqual(['p-zavod', 'p-gleb', 'p-kontur', 'p-pole']);
    expect(matches[1].mentor_id).toBe('p-zavod');
    expect(matches[0].explanation).toContain('Есть подтверждённый результат в вашей отрасли');
    expect(matches[1].explanation).toContain('договор и ответственность несёт Инженерное бюро Цех данных');
  });

  it('исполнитель с красным флагом в подбор не попадает, даже если его проверил оператор', () => {
    const flagged = seed.performers.map((item) =>
      item.id === 'p-zavod' ? { ...item, reliability: { ...item.reliability!, court_cases_as_defendant: 1 } } : item,
    );
    const ids = pickCandidates(task, flagged, seed.passports).map((match) => match.performer_id);
    expect(ids).not.toContain('p-zavod');
    // Пара без надёжного наставника тоже выпадает
    expect(ids).not.toContain('p-gleb');
  });

  it('пара не попадает в подбор, если наставник сам этот тип задачи не делает', () => {
    const narrowed = seed.performers.map((item) =>
      item.id === 'p-zavod' ? { ...item, solution_ids: item.solution_ids.filter((id) => id !== 'quality-vision') } : item,
    );
    const ids = pickCandidates(task, narrowed, seed.passports).map((match) => match.performer_id);
    expect(ids).not.toContain('p-gleb');
  });

  it('исполнитель без проверки оператора и исполнитель с другим типом решения в подбор не идут', () => {
    const hotel = { id: 't2', industry_id: 'hospitality', systems: ['WhatsApp'], solution_ids: ['requests-assistant', 'quality-vision'] };
    const ids = pickCandidates(hotel, seed.performers, seed.passports).map((match) => match.performer_id);
    expect(ids).not.toContain('p-akatsiya');
    expect(ids).not.toContain('p-kontur');
    expect(ids[0]).toBe('p-polden');
  });
});

describe('счёт исполнителя', () => {
  it('доля достижения цели считается в обе стороны и не выходит за границы', () => {
    expect(kpiAchievement({ direction: 'decrease', baseline: 45, target: 14, fact: 14 })).toBe(1);
    expect(kpiAchievement({ direction: 'decrease', baseline: 5, target: 2, fact: 2.9 })).toBe(0.7);
    expect(kpiAchievement({ direction: 'increase', baseline: 20, target: 30, fact: 19 })).toBe(0);
  });

  it('заказчик видит счёт словами, проваленный проект в нём назван', () => {
    const rep = reputationOf(passportsOf('p-signal', seed.passports));
    expect(reputationLine(rep)).toBe('Проектов: 3. Цель достигнута: 1, частично: 1, не достигнута: 1');
    expect(reputationLine(reputationOf([]))).toBe('Проектов с подтверждённым результатом пока нет');
  });

  it('без проектов оценка для подбора нейтральная, наставником становится исполнитель с высоким счётом', () => {
    expect(matchingReputation([])).toBe(0.5);
    expect(canMentor(reputationOf(passportsOf('p-zavod', seed.passports)))).toBe(true);
    expect(canMentor(reputationOf(passportsOf('p-timur', seed.passports)))).toBe(false);
  });
});

const offer: Offer = {
  price_rub: 1_500_000,
  weeks: 12,
  text: { summary: 'Поставим камеру на линию.', needs_from_client: 'Доступ к линии', tech_line: 'Камеры на линии' },
  drafted_by: 'template',
};
const newRequest = (): Request => ({
  id: 'r1',
  created_at: '2026-12-12T10:00:00.000Z',
  session_id: 's1',
  task_id: 't1',
  performer_id: 'p-kontur',
  mentor_id: null,
  state: 'sent',
  offer: null,
  result: null,
  events: [],
});
const taskCard = (baseline: number | null, target: number | null): TaskCard => ({
  id: 't1',
  created_at: '2026-12-12T09:00:00.000Z',
  session_id: 's1',
  version: 1,
  role: 'operations',
  industry_id: 'manufacturing',
  channel: 'association',
  company_label: null,
  title: 'Контроль брака на линии розлива',
  summary: 'Брак доезжает до сетей.',
  kpi_wording: 'Снизить долю пропущенного брака',
  text_by: 'template',
  facts: emptyFacts('Контроль брака на линии розлива', 'Брак', ['quality-vision']),
  kpi: { metric: 'Доля пропущенного брака', unit: '%', direction: 'decrease', baseline, target, data_source: 'Журнал ОТК' },
  status: 'draft',
  sample_examples: [],
});

describe('заявка и отклик', () => {
  it('путь без денег: отклик исполнителя, приём заказчиком, подтверждение итога', () => {
    let request = newRequest();
    expect(availableActions(request, 'performer')).toEqual(['offer', 'decline']);
    request = transition(request, 'offer', 'performer', { offer });
    expect(request.state).toBe('offered');
    expect(availableActions(request, 'customer')).toEqual(['decline', 'accept']);
    request = transition(request, 'accept', 'customer');
    expect(request.state).toBe('accepted');
    request = transition(request, 'complete', 'customer', { result: { outcome: 'full', kpi_fact: 1, note: null } });
    expect(request.state).toBe('done');
    expect(isFinal(request)).toBe(true);
    expect(request.events.map((event) => event.action)).toEqual(['offer', 'accept', 'complete']);
  });

  it('цену и срок называет исполнитель: без них отклик не уходит', () => {
    expect(() => transition(newRequest(), 'offer', 'performer')).toThrow(RequestError);
    expect(() => transition(newRequest(), 'offer', 'performer', { offer: { ...offer, price_rub: 0 } })).toThrow('цена и срок');
  });

  it('чужое действие и действие не в своём состоянии отклоняются', () => {
    expect(() => transition(newRequest(), 'offer', 'customer', { offer })).toThrow('не может выполнить');
    expect(() => transition(newRequest(), 'accept', 'customer')).toThrow('недоступно');
    const declined = transition(newRequest(), 'decline', 'performer');
    expect(declined.state).toBe('declined');
    expect(() => transition(declined, 'offer', 'performer', { offer })).toThrow('недоступно');
  });

  it('итог с цифрой становится записью портфолио, исход считает код', () => {
    const done = (fact: number | null) => {
      let request = transition(newRequest(), 'offer', 'performer', { offer });
      request = transition(request, 'accept', 'customer');
      return transition(request, 'complete', 'customer', { result: { outcome: 'full', kpi_fact: fact, note: null } });
    };
    const ctx = { id: 'pp-x', client_id: 'c1', client_public: 'Промышленность, Краснодарский край', repeat: false };
    expect(passportFromRequest(done(1), taskCard(3, 1.2), ctx)).toMatchObject({ outcome: 'full', sum_rub: 1_500_000, days: 84, origin: 'platform' });
    expect(passportFromRequest(done(1.7), taskCard(3, 1.2), ctx)?.outcome).toBe('partial');
    expect(passportFromRequest(done(2.8), taskCard(3, 1.2), ctx)?.outcome).toBe('missed');
    // Исполнитель назвал в отклике свою цель: судим по ней, а не по проценту из каталога
    const own = (fact: number) => {
      let request = transition(newRequest(), 'offer', 'performer', { offer: { ...offer, kpi_target: 2 } });
      request = transition(request, 'accept', 'customer');
      return transition(request, 'complete', 'customer', { result: { outcome: 'full', kpi_fact: fact, note: null } });
    };
    expect(agreedTarget(own(2), taskCard(3, 1.2))).toBe(2);
    expect(passportFromRequest(own(2), taskCard(3, 1.2), ctx)).toMatchObject({ outcome: 'full', kpi: { baseline: 3, target: 2, fact: 2 } });
    // Нет цифры до или после: запись в портфолио не появляется
    expect(passportFromRequest(done(null), taskCard(3, 1.2), ctx)).toBeNull();
    expect(passportFromRequest(done(1), taskCard(null, null), ctx)).toBeNull();
  });
});

const event = (session: string, type: FunnelEvent['type'], seconds: number, entry: EntryVariant, channel: FunnelEvent['channel'] = 'partner'): FunnelEvent => ({
  id: `${session}-${type}`,
  at: new Date(Date.UTC(2026, 11, 12, 12, 0, seconds)).toISOString(),
  session_id: session,
  type,
  role: null,
  industry_id: null,
  channel,
  entry,
  origin: 'live',
});

describe('воронка', () => {
  const events: FunnelEvent[] = [
    event('a', 'visit', 0, 'catalog_form'),
    event('a', 'request_submitted', 40, 'catalog_form'),
    event('b', 'visit', 0, 'catalog_form'),
    event('c', 'visit', 0, 'catalog_route'),
    event('c', 'first_number_shown', 60, 'catalog_route'),
    event('c', 'card_ready', 120, 'catalog_route'),
    event('c', 'performer_selected', 150, 'catalog_route'),
    event('d', 'visit', 0, 'catalog_route'),
    event('team', 'visit', 0, 'catalog_route', 'direct'),
  ];

  it('шаги считаются по разным сессиям', () => {
    const funnel = buildFunnel(events, { origin: 'live' });
    expect(funnel.find((row) => row.step === 'visit')?.sessions).toBe(5);
    expect(funnel.find((row) => row.step === 'performer_selected')?.sessions).toBe(1);
    expect(funnel.find((row) => row.step === 'result_confirmed')?.sessions).toBe(0);
  });

  it('сравнение входов считает заявки формы против отправленных ТЗ и сужается до канала замера', () => {
    const stats = entryStats(events, 'live', 'partner');
    expect(stats.find((row) => row.entry === 'catalog_form')).toMatchObject({ visits: 2, requests: 1, orders: 0 });
    expect(stats.find((row) => row.entry === 'catalog_route')).toMatchObject({ visits: 2, cards: 1, orders: 1, order_share: 0.5, median_seconds_to_first_number: 60 });
    expect(entryStats(events, 'live').find((row) => row.entry === 'catalog_route')?.visits).toBe(3);
  });
});

describe('проверка ИНН заказчика', () => {
  it('принимает номера с верными контрольными цифрами: десять знаков у компании, двенадцать у предпринимателя', () => {
    // Номера собраны для теста по формуле контрольных цифр и ни одной компании не принадлежат
    expect(isValidInn('9999000006')).toBe(true);
    expect(isValidInn('999900000097')).toBe(true);
  });

  it('отсекает опечатку, телефон и номер неверной длины', () => {
    expect(isValidInn('9999000007')).toBe(false);
    expect(isValidInn('9181234567')).toBe(false);
    expect(isValidInn('0000000000')).toBe(false);
    expect(isValidInn('99990000')).toBe(false);
    expect(isValidInn('999900000071')).toBe(false);
  });

  it('находит ИНН внутри названия компании', () => {
    expect(findInn('ООО Завод напитков, ИНН 9999000006')).toBe('9999000006');
    expect(findInn('ООО Завод напитков, тел 9181234567')).toBeNull();
  });

  it('мобильный номер, случайно прошедший контрольную цифру, ИНН не считается, пока перед ним нет слова ИНН', () => {
    // 9181234565 по формуле проходит как ИНН, а по виду это телефон без кода страны
    expect(isValidInn('9181234565')).toBe(true);
    expect(findInn('ООО Завод напитков, 9181234565')).toBeNull();
    expect(findInn('Звоните 9181234565, ИНН 9999000006')).toBe('9999000006');
    expect(findInn('ИНН: 9181234565')).toBe('9181234565');
    expect(findInn('ООО Завод, 2310000004')).toBe(isValidInn('2310000004') ? '2310000004' : null);
  });
});

describe('маскирование', () => {
  it('почта, телефон и длинный номер закрываются до модели и до записи', () => {
    const masked = maskPersonal('Пишите ivan@example.ru или звоните +7 918 123-45-67, ИНН 2310031475');
    expect(masked.text).not.toContain('ivan@example.ru');
    expect(masked.text).toContain('[почта]');
    expect(masked.text).toContain('[телефон]');
    expect(masked.hidden).toBeGreaterThanOrEqual(3);
  });

  it('закрывает телефон в любом написании, кириллическую почту и ник, а сумму в рублях не трогает', () => {
    const masked = maskPersonal('Звоните (918) 123-45-67 или 8.918.123.45.67, иван@почта.рф, тг @ivan_p. Бюджет 1 500 000 000 рублей, 30 часов в неделю, 2026 год');
    expect(masked.text).toBe('Звоните [телефон] или [телефон], [почта], тг [контакт]. Бюджет 1 500 000 000 рублей, 30 часов в неделю, 2026 год');
    expect(masked.hidden).toBe(4);
  });
});

// Тип нужен только для проверки сида в тестах выше
export type { Passport };
