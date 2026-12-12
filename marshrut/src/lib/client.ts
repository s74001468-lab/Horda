/** Помощники для экранов. Работают в браузере */

export async function api<T>(path: string, init?: { method?: string; body?: unknown }): Promise<T> {
  const response = await fetch(path, {
    method: init?.method ?? (init?.body ? 'POST' : 'GET'),
    headers: init?.body ? { 'Content-Type': 'application/json' } : undefined,
    body: init?.body ? JSON.stringify(init.body) : undefined,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error((data as { error?: string }).error ?? 'Не получилось. Повторите попытку');
  return data as T;
}

const number = new Intl.NumberFormat('ru-RU');

export const num = (value: number | null | undefined): string => (value == null ? 'нет данных' : number.format(value));
export const rub = (value: number | null | undefined): string => (value == null ? 'нет данных' : `${number.format(value)} ₽`);

/** Ключ незавершённой диагностики в sessionStorage: ответы живут в браузере, пока не собрана карточка */
export const DIAG_KEY = 'marshrut.diagnostic';

/** Событие для воронки. Сбой журнала показ не ломает */
export const track = (type: string, industryId?: string | null) =>
  api('/api/events', { body: { type, industry_id: industryId ?? null } }).catch(() => undefined);
