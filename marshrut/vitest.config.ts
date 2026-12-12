import { defineConfig } from 'vitest/config';

/**
 * Тесты не пишут снимок на диск и не ходят к модели.
 * Переменные заданы здесь, а не в строке команды: так npm run test работает и в Windows.
 */
export default defineConfig({
  test: {
    env: { STORE_PERSIST: 'off', LLM_PROVIDERS: 'mock' },
    exclude: ['node_modules/**', '.next/**'],
  },
});
