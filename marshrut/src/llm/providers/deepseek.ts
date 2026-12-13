import type { LLMProvider } from '../types';

/**
 * DeepSeek через origapi.net: API совместимо с OpenAI. Проверено живым запросом 13 декабря 2026.
 * Нужен ORIGAPI_API_KEY. Сертификат у адреса обычный, NODE_EXTRA_CA_CERTS не требуется.
 * Строгую схему (response_format json_schema) сервис не соблюдает и отвечает прозой, поэтому просим json_object,
 * а саму схему общий слой дописывает в системный промпт.
 * Сервис держит около 8 одновременных запросов, лишние получают 429: очередь слоя пускает 6 (LLM_CONCURRENCY_DEEPSEEK).
 */
const CHAT_URL = 'https://origapi.net/v1/chat/completions';

export const deepseek: LLMProvider = {
  name: 'deepseek',

  isConfigured: () => Boolean(process.env.ORIGAPI_API_KEY),

  async complete({ system, user, maxTokens, signal }) {
    const response = await fetch(process.env.ORIGAPI_CHAT_URL ?? CHAT_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${process.env.ORIGAPI_API_KEY}`,
      },
      body: JSON.stringify({
        model: process.env.DEEPSEEK_MODEL ?? 'deepseek-v4-pro',
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
        max_tokens: maxTokens,
        // Низкая температура: разбор задачи должен быть повторяемым, а текст брифа спокойным
        temperature: Number(process.env.DEEPSEEK_TEMPERATURE ?? 0.2),
        response_format: { type: 'json_object' },
        stream: false,
      }),
      signal,
    });
    // 429 и 5xx общий слой сразу передаёт следующему провайдеру в цепочке
    if (!response.ok) throw new Error(`DeepSeek ${response.status}: ${(await response.text()).slice(0, 300)}`);
    const data = await response.json();
    const text = data?.choices?.[0]?.message?.content;
    if (typeof text !== 'string' || !text.trim()) throw new Error('DeepSeek: в ответе нет choices[0].message.content');
    return text;
  },
};
