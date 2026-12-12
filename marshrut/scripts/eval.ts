/**
 * Эталонный набор: фразы из seed/demo-scenarios.json идут через настроенную модель последовательно.
 * Проверяется то, что обязана сделать модель: тип решения и числа из фразы с цитатами.
 * Отчёт ложится в docs/evals/. Во время чекпойнтов и защиты не запускать: набор занимает квоту.
 * Запуск: npm run eval
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

if (existsSync('.env.local')) {
  for (const line of readFileSync('.env.local', 'utf-8').split('\n')) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (match && process.env[match[1]] == null) process.env[match[1]] = match[2].replace(/^["']|["']$/g, '');
  }
}
process.env.STORE_PERSIST = 'off';

async function main() {
  const { seed } = await import('../src/seed');
  const { parsePhrase } = await import('../src/services/diagnostic');
  const { clearLLMCache } = await import('../src/llm');

  const rows: string[] = [];
  let passed = 0;
  for (const scenario of seed.demoScenarios) {
    clearLLMCache();
    const industry = seed.industries.find((item) => item.id === scenario.industry_id) ?? null;
    const result = await parsePhrase({ phrase: scenario.phrase, role: scenario.role, industry }, seed.solutions);
    const facts = result.facts;
    const expected = scenario.expected;
    const checks = {
      решение: facts?.solution_ids[0] === expected.solution_id,
      часы: (facts?.hours_per_week ?? null) === expected.from_phrase.hours_per_week,
      база: (facts?.kpi_baseline ?? null) === expected.from_phrase.kpi_baseline,
      бюджет: (facts?.budget_rub ?? null) === expected.from_phrase.budget_rub,
      срок: (facts?.deadline_weeks ?? null) === expected.from_phrase.deadline_weeks,
      системы: JSON.stringify([...(facts?.systems ?? [])].sort()) === JSON.stringify([...expected.from_phrase.systems].sort()),
    };
    const ok = Object.values(checks).every(Boolean);
    if (ok) passed += 1;
    const failed = Object.entries(checks)
      .filter(([, value]) => !value)
      .map(([name]) => name)
      .join(', ');
    rows.push(`| ${scenario.id} | ${result.provider} | ${result.ms} | ${ok ? 'да' : 'нет'} | ${failed || 'нет'} |`);
    console.log(`${ok ? 'ok ' : 'НЕТ'} ${scenario.id}: ${result.provider}, ${result.ms} мс${failed ? `, не сошлось: ${failed}` : ''}`);
  }

  const stamp = new Date().toISOString().slice(0, 16).replace(':', '-');
  const report = [
    `# Эталонный набор, ${stamp}`,
    '',
    `Пройдено ${passed} из ${seed.demoScenarios.length}. Провайдер template в столбце означает, что модель не ответила и сработал разбор по словарю.`,
    '',
    '| Сценарий | Кто ответил | Время, мс | Прошёл | Не сошлось |',
    '| --- | --- | --- | --- | --- |',
    ...rows,
    '',
  ].join('\n');
  mkdirSync('docs/evals', { recursive: true });
  writeFileSync(`docs/evals/${stamp}.md`, report);
  console.log(`\nПройдено ${passed} из ${seed.demoScenarios.length}. Отчёт: docs/evals/${stamp}.md`);
  if (passed < seed.demoScenarios.length) process.exit(1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
