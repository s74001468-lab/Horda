/**
 * Живая проверка провайдеров модели. Первое, что делает команда после получения ключей.
 * Читает .env.local, шлёт каждому настроенному провайдеру разбор одной фразы и печатает время ответа.
 * Запуск: npm run llm:ping
 */
import { existsSync, readFileSync } from 'node:fs';

// Node читает NODE_EXTRA_CA_CERTS один раз при старте: значение из .env.local на TLS уже не повлияет
const caAtStart = Boolean(process.env.NODE_EXTRA_CA_CERTS);

if (existsSync('.env.local')) {
  for (const line of readFileSync('.env.local', 'utf-8').split('\n')) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (match && process.env[match[1]] == null) process.env[match[1]] = match[2].replace(/^["']|["']$/g, '');
  }
}

async function main() {
  if (!caAtStart && process.env.GIGACHAT_AUTH_KEY) {
    console.warn(
      'Сертификат Минцифры для GigaChat не подключён. Задайте переменную в оболочке перед командой:\n' +
        '  macOS, Linux: NODE_EXTRA_CA_CERTS=./certs/russian_trusted_root_ca_pem.crt npm run llm:ping\n' +
        '  PowerShell:   $env:NODE_EXTRA_CA_CERTS="certs\\russian_trusted_root_ca_pem.crt"; npm run llm:ping',
    );
  }
  const { PhraseParseSchema } = await import('../src/contracts');
  const { generateJson, llmLog, providersStatus } = await import('../src/llm');
  const { deepseek } = await import('../src/llm/providers/deepseek');
  const { gigachat } = await import('../src/llm/providers/gigachat');
  const { yandex } = await import('../src/llm/providers/yandex');
  const { seed } = await import('../src/seed');
  const { mockParse, phraseSystemPrompt } = await import('../src/services/diagnostic');

  console.log('Настроены:', providersStatus());
  const phrase = seed.demoScenarios[0].phrase;
  let failed = 0;

  for (const provider of [deepseek, yandex, gigachat]) {
    if (!provider.isConfigured()) {
      console.log(`- ${provider.name}: ключей нет, пропуск`);
      continue;
    }
    const result = await generateJson({
      node: 'phrase_parse',
      version: `ping-${Date.now()}`,
      system: phraseSystemPrompt(seed.solutions, seed.industries[0], 'commercial'),
      user: phrase,
      schema: PhraseParseSchema,
      fallback: () => mockParse(phrase, seed.solutions),
      cache: false,
      providers: [provider],
    });
    if (result.provider === provider.name) {
      console.log(`- ${provider.name}: ответ за ${result.ms} мс, попыток ${result.attempts}`);
      console.log(`  решение ${result.data.solution_main}, часы ${result.data.hours_known ? result.data.hours_per_week : 'нет'}, цитата: ${result.data.hours_quote || 'нет'}`);
    } else {
      failed += 1;
      console.log(`- ${provider.name}: НЕ ОТВЕТИЛ, сработал шаблон. Причина: ${llmLog().at(-1)?.error ?? 'неизвестна'}`);
      console.log('  Подсказки: для Яндекса попробуйте YANDEX_BASE_URL=https://llm.api.cloud.yandex.net/v1/chat/completions и LLM_STRUCTURED=off;');
      console.log('  для GigaChat нужен сертификат Минцифры: NODE_EXTRA_CA_CERTS=./certs/russian_trusted_root_ca_pem.crt');
    }
  }
  if (failed > 0) process.exit(1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
