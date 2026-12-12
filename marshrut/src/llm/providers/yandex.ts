import type { LLMProvider } from '../types';

/**
 * YandexGPT через Yandex AI Studio, адрес в формате OpenAI.
 * Собрано по документации (декабрь 2026), на живом API НЕ проверено: первым делом запустите npm run llm:ping.
 * Нужны YANDEX_API_KEY и YANDEX_FOLDER_ID. Квота без подписки: две одновременные генерации.
 * Если ответ 4xx из-за response_format, поставьте LLM_STRUCTURED=off: схема всё равно уходит в тексте запроса.
 * Запасной адрес из документации: https://llm.api.cloud.yandex.net/v1/chat/completions (переменная YANDEX_BASE_URL).
 */
export const yandex: LLMProvider = {
  name: 'yandex',

  isConfigured: () => Boolean(process.env.YANDEX_API_KEY && process.env.YANDEX_FOLDER_ID),

  async complete({ system, user, jsonSchema, maxTokens, signal }) {
    const folderId = process.env.YANDEX_FOLDER_ID as string;
    const body: Record<string, unknown> = {
      model: `gpt://${folderId}/${process.env.YANDEX_MODEL ?? 'yandexgpt-5.1'}`,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user },
      ],
      max_tokens: maxTokens,
      // Ноль: один и тот же ввод должен давать один и тот же разбор
      temperature: 0,
    };
    if (process.env.LLM_STRUCTURED !== 'off') {
      // Форма из примера Яндекса: схема без обёртки name/strict
      body.response_format = { type: 'json_schema', json_schema: jsonSchema };
    }

    const response = await fetch(process.env.YANDEX_BASE_URL ?? 'https://ai.api.cloud.yandex.net/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Api-Key ${process.env.YANDEX_API_KEY}`,
        'OpenAI-Project': folderId,
      },
      body: JSON.stringify(body),
      signal,
    });
    if (!response.ok) throw new Error(`Yandex ${response.status}: ${(await response.text()).slice(0, 300)}`);
    const data = await response.json();
    const text = data?.choices?.[0]?.message?.content;
    if (typeof text !== 'string') throw new Error('Yandex: в ответе нет choices[0].message.content');
    return text;
  },
};
