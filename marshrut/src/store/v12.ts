import { Pool, type PoolConfig } from 'pg';
import { V12_FUNNEL_STEPS, V12_LIMITS, type FunnelResponse, type LeadBody, type RequestSnapshot, type V12FunnelStep } from '../contracts/v12';

/**
 * Хранилище версии 12. Два драйвера за одним интерфейсом:
 * PostgreSQL, если задана DATABASE_URL и база ответила, иначе память процесса.
 * Отказ соединения с базой переключает процесс на память и через минуту пробует базу снова: маршруты не падают.
 */

export interface StoredRequest {
  snapshot: RequestSnapshot;
  at: string;
}

export interface V12Store {
  readonly kind: 'postgres' | 'memory';
  touchVisitor(id: string): Promise<void>;
  getFavorites(visitorId: string): Promise<string[]>;
  setFavorites(visitorId: string, ids: string[]): Promise<void>;
  getRequest(visitorId: string): Promise<StoredRequest | null>;
  putRequest(visitorId: string, snapshot: RequestSnapshot): Promise<void>;
  deleteRequest(visitorId: string): Promise<void>;
  addLead(visitorId: string, lead: LeadBody): Promise<void>;
  /** false: такое же событие от посетителя уже было меньше 30 секунд назад, запись пропущена */
  addEvent(visitorId: string, type: V12FunnelStep, industry: string | null): Promise<boolean>;
  funnel(): Promise<FunnelResponse>;
}

/** Поля для списка заявок из снимка сайта: task, request.contact, industry, request.title */
export function snapshotColumns(snapshot: RequestSnapshot) {
  const text = (value: unknown): string | null => {
    if (value == null || value === '') return null;
    return (typeof value === 'string' ? value : JSON.stringify(value)).slice(0, 500);
  };
  const request = snapshot.request && typeof snapshot.request === 'object' ? (snapshot.request as Record<string, unknown>) : {};
  return { task: text(snapshot.task), contact: text(request.contact), industry: text(snapshot.industry), title: text(request.title) };
}

/** Сколько запросов хранится всего: 20 000 снимков по 200 КБ это не больше 4 ГБ */
const MAX_REQUEST_ROWS = 20_000;

const funnelFrom = (rows: { type: string; events: number; visitors: number }[], since: string | null): FunnelResponse => ({
  since: since ?? new Date().toISOString(),
  steps: V12_FUNNEL_STEPS.map((type) => {
    const row = rows.find((item) => item.type === type);
    return { type, events: row?.events ?? 0, visitors: row?.visitors ?? 0 };
  }),
});

// ---------- память ----------

interface MemoryData {
  visitors: Map<string, { created_at: string; seen_at: string }>;
  favorites: Map<string, string[]>;
  requests: Map<string, StoredRequest & ReturnType<typeof snapshotColumns>>;
  leads: (LeadBody & { visitor_id: string; at: string })[];
  events: { visitor_id: string; type: V12FunnelStep; industry: string | null; at: number }[];
}

export function createMemoryStore(now: () => number = Date.now): V12Store {
  const data: MemoryData = { visitors: new Map(), favorites: new Map(), requests: new Map(), leads: [], events: [] };
  return {
    kind: 'memory',
    async touchVisitor(id) {
      const at = new Date(now()).toISOString();
      const row = data.visitors.get(id);
      data.visitors.set(id, { created_at: row?.created_at ?? at, seen_at: at });
    },
    async getFavorites(visitorId) {
      return [...(data.favorites.get(visitorId) ?? [])];
    },
    async setFavorites(visitorId, ids) {
      data.favorites.set(visitorId, [...ids]);
    },
    async getRequest(visitorId) {
      const row = data.requests.get(visitorId);
      return row ? { snapshot: structuredClone(row.snapshot), at: row.at } : null;
    },
    async putRequest(visitorId, snapshot) {
      if (!data.requests.has(visitorId) && data.requests.size >= MAX_REQUEST_ROWS) return;
      data.requests.set(visitorId, { snapshot: structuredClone(snapshot), at: new Date(now()).toISOString(), ...snapshotColumns(snapshot) });
    },
    async deleteRequest(visitorId) {
      data.requests.delete(visitorId);
    },
    async addLead(visitorId, lead) {
      data.leads.push({ ...lead, visitor_id: visitorId, at: new Date(now()).toISOString() });
    },
    async addEvent(visitorId, type, industry) {
      const at = now();
      const recent = data.events.some(
        (event) => event.visitor_id === visitorId && event.type === type && at - event.at < V12_LIMITS.eventThrottleMs,
      );
      if (recent) return false;
      data.events.push({ visitor_id: visitorId, type, industry, at });
      return true;
    },
    async funnel() {
      const rows = V12_FUNNEL_STEPS.map((type) => {
        const list = data.events.filter((event) => event.type === type);
        return { type, events: list.length, visitors: new Set(list.map((event) => event.visitor_id)).size };
      });
      const first = data.events.length ? Math.min(...data.events.map((event) => event.at)) : null;
      return funnelFrom(rows, first == null ? null : new Date(first).toISOString());
    },
  };
}

// ---------- PostgreSQL ----------

const SCHEMA = `
CREATE TABLE IF NOT EXISTS v12_visitors (
  id text PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now(),
  seen_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS v12_favorites (
  visitor_id text PRIMARY KEY,
  ids jsonb NOT NULL DEFAULT '[]'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS v12_requests (
  visitor_id text PRIMARY KEY,
  snapshot jsonb NOT NULL,
  task text,
  contact text,
  industry text,
  title text,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS v12_leads (
  id bigserial PRIMARY KEY,
  visitor_id text NOT NULL,
  kind text NOT NULL,
  name text NOT NULL,
  phone text NOT NULL,
  company text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS v12_events (
  id bigserial PRIMARY KEY,
  visitor_id text NOT NULL,
  type text NOT NULL,
  industry text,
  at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS v12_events_visitor_type_at ON v12_events (visitor_id, type, at);
CREATE INDEX IF NOT EXISTS v12_events_type ON v12_events (type);
`;

/** Создаёт таблицы. Вызывается один раз на процесс, до первого запроса драйвера */
export async function migrate(pool: Pool): Promise<void> {
  await pool.query(SCHEMA);
}

export function createPgStore(pool: Pool): V12Store {
  return {
    kind: 'postgres',
    async touchVisitor(id) {
      await pool.query(
        'INSERT INTO v12_visitors (id) VALUES ($1) ON CONFLICT (id) DO UPDATE SET seen_at = now()',
        [id],
      );
    },
    async getFavorites(visitorId) {
      const { rows } = await pool.query<{ ids: unknown }>('SELECT ids FROM v12_favorites WHERE visitor_id = $1', [visitorId]);
      const ids = rows[0]?.ids;
      return Array.isArray(ids) ? ids.filter((id): id is string => typeof id === 'string') : [];
    },
    async setFavorites(visitorId, ids) {
      await pool.query(
        `INSERT INTO v12_favorites (visitor_id, ids, updated_at) VALUES ($1, $2::jsonb, now())
         ON CONFLICT (visitor_id) DO UPDATE SET ids = EXCLUDED.ids, updated_at = now()`,
        [visitorId, JSON.stringify(ids)],
      );
    },
    async getRequest(visitorId) {
      const { rows } = await pool.query<{ snapshot: RequestSnapshot; updated_at: Date }>(
        'SELECT snapshot, updated_at FROM v12_requests WHERE visitor_id = $1',
        [visitorId],
      );
      return rows[0] ? { snapshot: rows[0].snapshot, at: rows[0].updated_at.toISOString() } : null;
    },
    async putRequest(visitorId, snapshot) {
      const columns = snapshotColumns(snapshot);
      // Потолок числа запросов: без него поток запросов без куки забивает диск снимками.
      // Свой запрос обновить можно всегда, новый появляется только пока есть место.
      const result = await pool.query(
        `INSERT INTO v12_requests (visitor_id, snapshot, task, contact, industry, title, updated_at)
         SELECT $1, $2::jsonb, $3, $4, $5, $6, now()
         WHERE EXISTS (SELECT 1 FROM v12_requests WHERE visitor_id = $1)
            OR (SELECT count(*) FROM v12_requests) < $7
         ON CONFLICT (visitor_id) DO UPDATE SET snapshot = EXCLUDED.snapshot, task = EXCLUDED.task, contact = EXCLUDED.contact,
           industry = EXCLUDED.industry, title = EXCLUDED.title, updated_at = now()`,
        [visitorId, JSON.stringify(snapshot), columns.task, columns.contact, columns.industry, columns.title, MAX_REQUEST_ROWS],
      );
      if (result.rowCount === 0) console.warn('[v12] хранилище запросов заполнено, новый запрос не сохранён');
    },
    async deleteRequest(visitorId) {
      await pool.query('DELETE FROM v12_requests WHERE visitor_id = $1', [visitorId]);
    },
    async addLead(visitorId, lead) {
      await pool.query('INSERT INTO v12_leads (visitor_id, kind, name, phone, company) VALUES ($1, $2, $3, $4, $5)', [
        visitorId,
        lead.kind,
        lead.name,
        lead.phone,
        lead.company,
      ]);
    },
    async addEvent(visitorId, type, industry) {
      const { rowCount } = await pool.query(
        `INSERT INTO v12_events (visitor_id, type, industry)
         SELECT $1, $2, $3
         WHERE NOT EXISTS (
           SELECT 1 FROM v12_events WHERE visitor_id = $1 AND type = $2 AND at > now() - make_interval(secs => $4::double precision)
         )`,
        [visitorId, type, industry, V12_LIMITS.eventThrottleMs / 1000],
      );
      return (rowCount ?? 0) > 0;
    },
    async funnel() {
      const { rows } = await pool.query<{ type: string; events: string; visitors: string }>(
        'SELECT type, count(*) AS events, count(DISTINCT visitor_id) AS visitors FROM v12_events GROUP BY type',
      );
      const since = await pool.query<{ since: Date | null }>('SELECT min(at) AS since FROM v12_events');
      return funnelFrom(
        rows.map((row) => ({ type: row.type, events: Number(row.events), visitors: Number(row.visitors) })),
        since.rows[0]?.since ? since.rows[0].since.toISOString() : null,
      );
    },
  };
}

// ---------- выбор драйвера ----------

const RETRY_MS = 60_000;

interface Holder {
  memory: V12Store;
  pool: Pool | null;
  pg: V12Store | null;
  ready: Promise<V12Store> | null;
  failedAt: number;
}
const scope = globalThis as unknown as { __hordaV12?: Holder };
const holder: Holder = (scope.__hordaV12 ??= { memory: createMemoryStore(), pool: null, pg: null, ready: null, failedAt: 0 });

/** Ошибка соединения: класс 08, отказ сокета, таймаут. Ошибка данных драйвер не переключает */
export function isConnectionError(error: unknown): boolean {
  const code = (error as { code?: string } | null)?.code ?? '';
  const text = (error as Error | null)?.message ?? '';
  // Ожидание свободного соединения пула это нагрузка, а не отказ базы: процесс на память не переключаем
  if (/timeout exceeded when trying to connect/i.test(text)) return false;
  if (code.startsWith('08') || code.startsWith('57P') || code === '53300') return true;
  if (/^E(CONNREFUSED|CONNRESET|NOTFOUND|TIMEDOUT|PIPE|AI_AGAIN)$/.test(code)) return true;
  const message = (error as Error | null)?.message ?? '';
  return /timeout|terminated|Connection|connect/i.test(message);
}

function markFailed(error: unknown) {
  const reason = (error as Error).message || (error as { code?: string }).code || String(error);
  console.error('[v12 store] PostgreSQL недоступен, данные пишутся в память процесса:', reason);
  holder.pg = null;
  holder.ready = null;
  holder.failedAt = Date.now();
  const pool = holder.pool;
  holder.pool = null;
  pool?.end().catch(() => undefined);
}

async function connect(url: string): Promise<V12Store> {
  const config: PoolConfig = { connectionString: url, max: 10, connectionTimeoutMillis: 3_000, idleTimeoutMillis: 30_000, query_timeout: 5_000, statement_timeout: 5_000 };
  const pool = new Pool(config);
  // Обрыв простаивающего соединения не должен ронять процесс
  pool.on('error', (error) => console.error('[v12 store] ошибка соединения в пуле:', error.message));
  try {
    await migrate(pool);
  } catch (error) {
    pool.end().catch(() => undefined);
    throw error;
  }
  holder.pool = pool;
  holder.pg = createPgStore(pool);
  return holder.pg;
}

/** Действующий драйвер. Первое обращение к базе создаёт таблицы */
export async function v12Store(): Promise<V12Store> {
  const url = process.env.DATABASE_URL;
  if (!url) return holder.memory;
  if (holder.pg) return holder.pg;
  if (!holder.ready) {
    if (holder.failedAt && Date.now() - holder.failedAt < RETRY_MS) return holder.memory;
    holder.ready = connect(url);
  }
  try {
    return await holder.ready;
  } catch (error) {
    markFailed(error);
    return holder.memory;
  }
}

/**
 * Операция с хранилищем. Отказ соединения посреди запроса переводит процесс на память и повторяет операцию там.
 * Ошибка данных пробрасывается: маршрут отвечает 500.
 */
export async function withStore<T>(run: (store: V12Store) => Promise<T>): Promise<T> {
  const store = await v12Store();
  try {
    return await run(store);
  } catch (error) {
    if (store.kind !== 'postgres' || !isConnectionError(error)) throw error;
    markFailed(error);
    return run(holder.memory);
  }
}
