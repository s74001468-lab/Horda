import { randomUUID } from 'node:crypto';
import type { LLMProvider } from '../types';

/**
 * GigaChat, запасной провайдер. Собрано по документации (декабрь 2026), на живом API НЕ проверено.
 * Сбер сворачивает прежний сервис: по документации рабочим остаётся личный доступ (Freemium, scope GIGACHAT_API_PERS)
 * на адресе api.giga.chat. Проверьте живым запросом: npm run llm:ping.
 * Нужен GIGACHAT_AUTH_KEY. У личного доступа один поток: очередь слоя держит для GigaChat один вызов.
 * Хост авторизации требует сертификат Минцифры: скачайте russian_trusted_root_ca_pem.crt с gosuslugi.ru/crt
 * и запускайте с NODE_EXTRA_CA_CERTS=./certs/russian_trusted_root_ca_pem.crt. Проверку TLS не отключайте.
 */
const OAUTH_URL = 'https://ngw.devices.sberbank.ru:9443/api/v2/oauth';
const CHAT_URL = 'https://api.giga.chat/v1/chat/completions';

// Токен живёт на globalThis: Next.js может загрузить модуль больше одного раза
const holder = globalThis as unknown as { __marshrutGigaToken?: { value: string; expiresAt: number } | null };

async function getToken(signal?: AbortSignal): Promise<string> {
  // Токен живёт 30 минут, обновляем за минуту до истечения
  const token = holder.__marshrutGigaToken;
  if (token && token.expiresAt - Date.now() > 60_000) return token.value;
  const response = await fetch(process.env.GIGACHAT_OAUTH_URL ?? OAUTH_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Accept: 'application/json',
      RqUID: randomUUID(),
      Authorization: `Basic ${process.env.GIGACHAT_AUTH_KEY}`,
    },
    body: `scope=${process.env.GIGACHAT_SCOPE ?? 'GIGACHAT_API_PERS'}`,
    signal,
  });
  if (!response.ok) throw new Error(`GigaChat OAuth ${response.status}: ${(await response.text()).slice(0, 300)}`);
  const data = (await response.json()) as { access_token: string; expires_at: number };
  holder.__marshrutGigaToken = { value: data.access_token, expiresAt: data.expires_at };
  return data.access_token;
}

export const gigachat: LLMProvider = {
  name: 'gigachat',

  isConfigured: () => Boolean(process.env.GIGACHAT_AUTH_KEY),

  async complete({ system, user, jsonSchema, maxTokens, signal }) {
    const body: Record<string, unknown> = {
      model: process.env.GIGACHAT_MODEL ?? 'GigaChat-2-Max',
      // Системное сообщение одно и первым, иначе 422
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user },
      ],
      max_tokens: maxTokens,
      // Близко к нулю: один ввод даёт один ответ. На живом API не проверено; при отказе 422 задайте GIGACHAT_TEMPERATURE
      temperature: Number(process.env.GIGACHAT_TEMPERATURE ?? 0.001),
      stream: false,
    };
    if (process.env.LLM_STRUCTURED !== 'off') {
      body.response_format = { type: 'json_schema', schema: jsonSchema, strict: true };
    }

    const send = async () =>
      fetch(process.env.GIGACHAT_CHAT_URL ?? CHAT_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          Authorization: `Bearer ${await getToken(signal)}`,
        },
        body: JSON.stringify(body),
        signal,
      });

    let response = await send();
    if (response.status === 401) {
      // Токен истёк: сбросить и повторить один раз
      holder.__marshrutGigaToken = null;
      response = await send();
    }
    if (!response.ok) throw new Error(`GigaChat ${response.status}: ${(await response.text()).slice(0, 300)}`);
    const data = await response.json();
    const choice = data?.choices?.[0];
    if (choice?.finish_reason === 'blacklist') throw new Error('GigaChat: запрос отклонён фильтром (finish_reason=blacklist)');
    const text = choice?.message?.content;
    if (typeof text !== 'string') throw new Error('GigaChat: в ответе нет choices[0].message.content');
    return text;
  },
};
