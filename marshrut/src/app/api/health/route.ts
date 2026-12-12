import { NextResponse } from 'next/server';
import { isCacheOnly, llmLog, providersStatus } from '@/llm';
import { seed } from '@/seed';
import { events, listTasks } from '@/store';

/** Проверка живости: провайдеры модели, сид, хранилище и последние вызовы модели без текстов запросов */
export async function GET() {
  const log = llmLog();
  return NextResponse.json({
    ok: true,
    time: new Date().toISOString(),
    providers: providersStatus(),
    providers_chain: process.env.LLM_PROVIDERS ?? 'yandex,gigachat',
    cache_only: isCacheOnly(),
    cache_first: process.env.LLM_CACHE_FIRST !== 'off',
    // Путь к снимку наружу не отдаём: достаточно знать, задан ли он переменной и пишется ли снимок
    store: {
      path_from_env: Boolean(process.env.DATABASE_PATH),
      persist: process.env.STORE_PERSIST !== 'off',
      tasks: listTasks().length,
      events: events().length,
    },
    llm_calls: { total: log.length, last: log.slice(-5) },
    seed: {
      industries: seed.industries.length,
      solutions: seed.solutions.length,
      performers: seed.performers.length,
      passports: seed.passports.length,
      hints: seed.hints.length,
      hypotheses: seed.hypotheses.length,
      sandbox: seed.sandbox.length,
      demo_scenarios: seed.demoScenarios.length,
    },
  });
}
