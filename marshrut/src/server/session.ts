import { randomUUID } from 'node:crypto';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { FUNNEL_STEPS, type DemoSession, type EventType, type FunnelEvent } from '../contracts';
import { events, getSession, putSession, track } from '../store';

/**
 * Демо-сессия вместо регистрации. Сервер ставит куку при первом обращении к API,
 * каждая созданная запись несёт id сессии. В бою куку заменяет авторизация.
 * Вызывать только из route handlers: серверные компоненты куку поставить не могут.
 */

export const SESSION_COOKIE = 'msid';
const THREE_DAYS = 60 * 60 * 24 * 3;

export async function currentSession(): Promise<DemoSession> {
  const jar = await cookies();
  const id = jar.get(SESSION_COOKIE)?.value;
  const existing = id ? getSession(id) : null;
  if (existing) return existing;
  const session = putSession({
    id: randomUUID(),
    created_at: new Date().toISOString(),
    role: null,
    channel: 'direct',
    entry: 'route',
    persona: 'customer',
  });
  jar.set(SESSION_COOKIE, session.id, { httpOnly: true, sameSite: 'lax', path: '/', maxAge: THREE_DAYS });
  return session;
}

const STEP_TYPES = new Set<string>(FUNNEL_STEPS);

/** Запись события в журнал. Шаги воронки пишутся один раз на сессию */
export function trackEvent(session: DemoSession, type: EventType, industryId: string | null = null): void {
  if (STEP_TYPES.has(type) && events().some((event) => event.session_id === session.id && event.type === type)) return;
  const event: FunnelEvent = {
    id: randomUUID(),
    at: new Date().toISOString(),
    session_id: session.id,
    type,
    role: session.role,
    industry_id: industryId,
    channel: session.channel,
    entry: session.entry,
    origin: 'live',
  };
  track(event);
}

export const bad = (message: string, status = 400) => NextResponse.json({ error: message }, { status });

// ---------- защита расхода модели ----------

const SESSION_DAY_LIMIT = Number(process.env.LLM_SESSION_DAY_LIMIT ?? 30);
const GLOBAL_DAY_LIMIT = Number(process.env.LLM_GLOBAL_DAY_LIMIT ?? 2000);

interface Usage {
  day: string;
  used: number;
  /** Сколько вызовов этой сессии идёт сейчас */
  busy: number;
}
const holder = globalThis as unknown as { __marshrutLimits?: Map<string, Usage>; __marshrutGlobal?: Usage; __marshrutLimitWarnAt?: number };
const limits = (holder.__marshrutLimits ??= new Map());
/** Потолок строк учёта: сверх него уходят вчерашние и свободные строки */
const LIMITS_MAX = 50_000;
const HOUR = 60 * 60 * 1000;

function prune(today: string) {
  if (limits.size <= LIMITS_MAX) return;
  for (const [key, row] of limits) if (row.day !== today && !row.busy) limits.delete(key);
  // Всё сегодняшнее: убираем самые старые свободные строки, пока не влезем
  for (const [key, row] of limits) {
    if (limits.size <= LIMITS_MAX) break;
    if (!row.busy) limits.delete(key);
  }
}

export interface ModelSlot {
  /** false: дневной лимит исчерпан. Модель не вызываем, работает разбор по словарю и шаблоны */
  allowModel: boolean;
  /** Освободить слот. calls: сколько раз модель была вызвана на самом деле */
  release: (calls: number) => void;
}

/**
 * Одна сессия держит один вызов модели одновременно. В день сессии положено SESSION_DAY_LIMIT вызовов,
 * всем сессиям вместе GLOBAL_DAY_LIMIT: запросы без куки не должны выжечь квоту показа.
 * Считаются только настоящие вызовы модели: работа на шаблонах лимит не тратит.
 * Возвращает null, если предыдущий запрос этой сессии ещё выполняется.
 */
export function takeModelSlot(sessionId: string, parallel = 1): ModelSlot | null {
  const today = new Date().toISOString().slice(0, 10);
  const fresh = (row: Usage | undefined): Usage => (row && row.day === today ? row : { day: today, used: 0, busy: 0 });
  const mine = fresh(limits.get(sessionId));
  const all = (holder.__marshrutGlobal = fresh(holder.__marshrutGlobal));
  if (mine.busy >= parallel) return null;
  mine.busy += 1;
  if (!limits.has(sessionId)) prune(today);
  limits.set(sessionId, mine);
  if (all.used >= GLOBAL_DAY_LIMIT && Date.now() - (holder.__marshrutLimitWarnAt ?? 0) > HOUR) {
    holder.__marshrutLimitWarnAt = Date.now();
    console.warn(`[llm] общий дневной лимит вызовов модели исчерпан: ${all.used} из ${GLOBAL_DAY_LIMIT}, до конца суток ответы по правилам`);
  }
  return {
    allowModel: mine.used < SESSION_DAY_LIMIT && all.used < GLOBAL_DAY_LIMIT,
    release: (calls) => {
      mine.busy = Math.max(0, mine.busy - 1);
      mine.used += calls;
      all.used += calls;
    },
  };
}
