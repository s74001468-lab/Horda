/**
 * Проверка сида: контракты, ссылки между файлами и демо-сценарии от фразы до подбора и отклика.
 * Работает без модели: фразу разбирает словарь каталога. Запуск: npm run seed:check
 */
import { applyAnswer, factsFromPhrase, nextQuestion } from '../src/core/diagnostic';
import { isReliable, reliabilityFlags } from '../src/core/matching';
import { passportsOf, reputationLine, reputationOf } from '../src/core/reputation';
import { transition } from '../src/core/request';
import { seed } from '../src/seed';
import { mockParse } from '../src/services/diagnostic';
import { openRequest, passportForRequest, templateOfferText } from '../src/services/request';
import { buildTaskCard, cardView, mainSolution, matchesForTask, plainTaskText } from '../src/services/task';

let failures = 0;
const check = (ok: boolean, message: string) => {
  if (!ok) {
    failures += 1;
    console.error(`  ОШИБКА: ${message}`);
  }
};
const rub = (value: number | null) => (value == null ? 'нет' : `${new Intl.NumberFormat('ru-RU').format(value)} ₽`);

const solutionIds = new Set(seed.solutions.map((item) => item.id));
const industryIds = new Set(seed.industries.map((item) => item.id));
const performerIds = new Set(seed.performers.map((item) => item.id));

// ---------- ссылки ----------
for (const solution of seed.solutions) {
  for (const id of solution.industries) check(industryIds.has(id), `Решение ${solution.id}: нет отрасли ${id}`);
  check(solution.sandbox_id == null || seed.sandbox.some((item) => item.id === solution.sandbox_id), `Решение ${solution.id}: нет пробы ${solution.sandbox_id}`);
}
for (const performer of seed.performers) {
  for (const id of performer.solution_ids) check(solutionIds.has(id), `Исполнитель ${performer.id}: нет решения ${id}`);
  for (const id of performer.industries) check(industryIds.has(id), `Исполнитель ${performer.id}: нет отрасли ${id}`);
  if (performer.kind === 'junior') {
    const mentor = seed.performers.find((item) => item.id === performer.mentor_id);
    check(mentor != null && mentor.kind !== 'junior', `Начинающий ${performer.id}: наставник не найден`);
    check(performer.reliability == null, `Начинающий ${performer.id}: проверку по реестрам проходит наставник`);
  } else {
    check(performer.reliability != null, `Исполнитель ${performer.id}: нет проверки по реестрам`);
  }
}
for (const passport of seed.passports) {
  check(performerIds.has(passport.performer_id), `Портфолио ${passport.id}: нет исполнителя ${passport.performer_id}`);
  check(solutionIds.has(passport.solution_id), `Портфолио ${passport.id}: нет решения ${passport.solution_id}`);
  check(industryIds.has(passport.industry_id), `Портфолио ${passport.id}: нет отрасли ${passport.industry_id}`);
}

// ---------- исполнители: две проверки и счёт ----------
console.log('Исполнители:');
for (const performer of seed.performers) {
  const rep = reputationOf(passportsOf(performer.id, seed.passports));
  const flags = performer.kind === 'junior' ? [] : reliabilityFlags(performer.reliability);
  const status =
    performer.kind === 'junior'
      ? 'начинающий, идёт парой'
      : !performer.verified_by_association
        ? 'портфолио не проверено оператором'
        : flags.length > 0
          ? `НЕ прошёл реестры: ${flags.join('; ')}`
          : 'обе проверки пройдены';
  console.log(`  ${performer.id.padEnd(11)} ${reputationLine(rep)}; заказчиков ${rep.clients}; ${status}`);
}

// Вход обещает трёх проверенных исполнителей: у каждого типа решения их должно хватать
for (const solution of seed.solutions) {
  const ready = seed.performers.filter(
    (performer) =>
      performer.kind !== 'junior' &&
      performer.verified_by_association &&
      isReliable(performer.reliability) &&
      performer.solution_ids.includes(solution.id),
  );
  check(ready.length >= 3, `Тип решения ${solution.id}: исполнителей с двумя проверками ${ready.length}, нужно не меньше трёх`);
}
// В сиде должен быть хотя бы один исполнитель с красным флагом: на нём видно, что реестры отсекают
check(
  seed.performers.some((performer) => performer.kind !== 'junior' && !isReliable(performer.reliability)),
  'В сиде нет исполнителя с красным флагом: проверку надёжности не на чем показать',
);

// ---------- сценарии: фраза, вопросы, ТЗ, подбор ----------
console.log('\nДемо-сценарии:');
for (const scenario of seed.demoScenarios) {
  check(industryIds.has(scenario.industry_id), `Сценарий ${scenario.id}: нет отрасли ${scenario.industry_id}`);
  const parsed = mockParse(scenario.phrase, seed.solutions);
  let facts = factsFromPhrase(scenario.phrase, parsed, seed.solutions);
  if (!facts) {
    check(false, `Сценарий ${scenario.id}: фраза не разобрана`);
    continue;
  }
  const expected = scenario.expected;
  const solution = mainSolution(facts, seed.solutions);
  check(solution.id === expected.solution_id, `Сценарий ${scenario.id}: решение ${solution.id}, ждали ${expected.solution_id}`);
  check(facts.hours_per_week === expected.from_phrase.hours_per_week, `Сценарий ${scenario.id}: часы из фразы ${facts.hours_per_week}, ждали ${expected.from_phrase.hours_per_week}`);
  check(facts.kpi_baseline === expected.from_phrase.kpi_baseline, `Сценарий ${scenario.id}: показатель из фразы ${facts.kpi_baseline}, ждали ${expected.from_phrase.kpi_baseline}`);
  check(facts.budget_rub === expected.from_phrase.budget_rub, `Сценарий ${scenario.id}: бюджет из фразы ${facts.budget_rub}, ждали ${expected.from_phrase.budget_rub}`);
  check(facts.deadline_weeks === expected.from_phrase.deadline_weeks, `Сценарий ${scenario.id}: срок из фразы ${facts.deadline_weeks}, ждали ${expected.from_phrase.deadline_weeks}`);
  check(
    JSON.stringify(facts.systems) === JSON.stringify(expected.from_phrase.systems),
    `Сценарий ${scenario.id}: системы из фразы ${facts.systems.join(', ')}, ждали ${expected.from_phrase.systems.join(', ')}`,
  );

  let asked = 0;
  for (let question = nextQuestion(facts, solution); question; question = nextQuestion(facts, solution)) {
    const answer = scenario.answers.find((item) => item.question_id === question?.id);
    if (!answer) {
      check(false, `Сценарий ${scenario.id}: нет ответа на вопрос ${question.id}`);
      break;
    }
    facts = applyAnswer(facts, question, answer.labels);
    asked += 1;
  }

  const task = buildTaskCard(facts, plainTaskText(facts, solution), 'template', seed.solutions, {
    id: `t-${scenario.id}`,
    session_id: 's-check',
    role: scenario.role,
    industry_id: scenario.industry_id,
    channel: scenario.channel,
    company_label: scenario.company_label,
  });
  const view = cardView(task, seed.solutions);
  check(view.quality_score === expected.quality_score, `Сценарий ${scenario.id}: полнота ТЗ ${view.quality_score}, ждали ${expected.quality_score}`);
  check(view.verdict === expected.verdict, `Сценарий ${scenario.id}: вывод ${view.verdict}, ждали ${expected.verdict}`);

  const matches = matchesForTask(task, seed.performers, seed.passports);
  const companies = matches.filter((match) => match.mentor_id == null);
  check(companies.length === 3, `Сценарий ${scenario.id}: компаний в подборе ${companies.length}, нужно три`);
  if (expected.top_performer_id) {
    check(matches[0]?.performer_id === expected.top_performer_id, `Сценарий ${scenario.id}: первый в подборе ${matches[0]?.performer_id}, ждали ${expected.top_performer_id}`);
  }

  console.log(`  ${scenario.id}: ${solution.title}`);
  console.log(`    вопросов задано ${asked} из 6; полнота ТЗ ${view.quality_score}/6; вывод ${view.verdict}`);
  console.log(`    цена проблемы ${rub(view.potential.loss_month_rub)} в мес.; бюджет ${rub(task.facts.budget_rub)} (${view.budget_fit}); ориентир ${rub(solution.price_range_rub.min)} - ${rub(solution.price_range_rub.max)}`);
  console.log(`    показатель: ${task.kpi.baseline ?? 'нет'} -> ${task.kpi.target ?? 'нет'} ${task.kpi.unit}`);
  console.log(`    подбор: ${matches.map((match) => (match.mentor_id ? `${match.performer_id}+${match.mentor_id}` : match.performer_id) + ' ' + match.score).join(' | ')}`);

  // Главный сценарий доводим до конца: заявка, отклик, обмен контактами, подтверждённый итог, запись в портфолио
  if (scenario.id === seed.demoScenarios[0].id) {
    const pick = companies[2];
    const performer = seed.performers.find((item) => item.id === pick.performer_id);
    if (!performer || task.kpi.target == null) {
      check(false, `Сценарий ${scenario.id}: не на ком показать путь заявки`);
      continue;
    }
    let request = openRequest(task, pick, { id: 'r-check', session_id: 's-check' });
    request = transition(request, 'offer', 'performer', {
      offer: { price_rub: 1_500_000, weeks: 12, text: templateOfferText(task, performer, solution), drafted_by: 'template' },
    });
    request = transition(request, 'accept', 'customer');
    request = transition(request, 'complete', 'customer', { result: { outcome: 'full', kpi_fact: task.kpi.target, note: null } });
    const passport = passportForRequest(request, task, seed.industries, seed.passports, 'pp-check');
    check(passport != null && passport.outcome === 'full', `Сценарий ${scenario.id}: запись в портфолио не появилась`);
    if (passport) {
      const before = reputationLine(reputationOf(passportsOf(performer.id, seed.passports)));
      const after = reputationLine(reputationOf(passportsOf(performer.id, [...seed.passports, passport])));
      console.log(`    путь заявки: ${request.events.map((event) => event.to).join(' -> ')}; ${performer.id}: ${before} => ${after}`);
    }
  }
}

console.log(
  `\n${failures === 0 ? 'Сид в порядке' : `Ошибок: ${failures}`}: отраслей ${seed.industries.length}, решений ${seed.solutions.length}, исполнителей ${seed.performers.length}, ` +
    `записей портфолио ${seed.passports.length}, подсказок ${seed.hints.length}, гипотез ${seed.hypotheses.length}, проб ${seed.sandbox.length}, сценариев ${seed.demoScenarios.length}`,
);
process.exit(failures === 0 ? 0 : 1);
