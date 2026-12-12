import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import type { DemoSession, FunnelEvent, Passport, Request, RequestState, TaskCard } from '../contracts';
import { seed } from '../seed';

/**
 * Хранилище прототипа. Записи посетителей лежат в памяти процесса и сбрасываются снимком в JSON-файл,
 * поэтому переживают перезапуск. Сид лежит отдельно и не меняется.
 * Каждая запись несёт session_id: посетитель видит сид и свои записи, чужой сброс его данные не трогает.
 * В бою за тем же набором функций стоит Postgres (см. README, таблица прототип и бой).
 * Путь к файлу: DATABASE_PATH, на Amvera /data/store.json, локально ./.data/store.json.
 * Приложение работает в одном экземпляре: обновление заявки проверяет ожидаемое состояние.
 */

/** Смена формы данных: поднимите версию, старый снимок будет отброшен при старте */
export const STORE_VERSION = 2;

interface Db {
  version: number;
  sessions: Record<string, DemoSession>;
  tasks: Record<string, TaskCard>;
  requests: Record<string, Request>;
  passports: Passport[];
  events: FunnelEvent[];
}

const emptyDb = (): Db => ({
  version: STORE_VERSION,
  sessions: {},
  tasks: {},
  requests: {},
  passports: [],
  events: [],
});

const filePath = () => process.env.DATABASE_PATH ?? './.data/store.json';

function load(): Db {
  // Во время сборки и в тестах файл не читаем
  if (process.env.NEXT_PHASE === 'phase-production-build' || process.env.STORE_PERSIST === 'off') return emptyDb();
  try {
    // Путь к снимку приходит из переменной окружения: сборщику сказано не тянуть за ним весь проект
    const file = filePath();
    if (!existsSync(/*turbopackIgnore: true*/ file)) return emptyDb();
    let parsed: Partial<Db>;
    try {
      parsed = JSON.parse(readFileSync(/*turbopackIgnore: true*/ file, 'utf-8')) as Partial<Db>;
    } catch {
      // Битый снимок не выбрасываем молча: копия остаётся рядом, сервер стартует с пустого
      copyFileSync(/*turbopackIgnore: true*/ file, /*turbopackIgnore: true*/ `${file}.broken.bak`);
      console.warn('[store] снимок не читается: начинаем с пустого, копия лежит рядом с расширением .broken.bak');
      return emptyDb();
    }
    // Снимок без какой-то таблицы не роняет маршруты: недостающее берётся пустым
    if (parsed.version === STORE_VERSION) {
      return {
        version: STORE_VERSION,
        sessions: parsed.sessions ?? {},
        tasks: parsed.tasks ?? {},
        requests: parsed.requests ?? {},
        passports: Array.isArray(parsed.passports) ? parsed.passports : [],
        events: Array.isArray(parsed.events) ? parsed.events : [],
      };
    }
    // Форма данных сменилась: старый снимок не читаем, но и не теряем. В нём может лежать журнал замера
    copyFileSync(/*turbopackIgnore: true*/ file, /*turbopackIgnore: true*/ `${file}.v${parsed.version}.bak`);
    console.warn(`[store] версия снимка ${parsed.version}, ждали ${STORE_VERSION}: начинаем с пустого, копия лежит рядом с расширением .bak`);
    return emptyDb();
  } catch {
    return emptyDb();
  }
}

// Состояние на globalThis: Next.js может загрузить модуль больше одного раза
const holder = globalThis as unknown as { __marshrutDb?: Db; __marshrutSave?: ReturnType<typeof setTimeout> };
const db = (): Db => (holder.__marshrutDb ??= load());

function writeSnapshot() {
  try {
    mkdirSync(dirname(filePath()), { recursive: true });
    const tmp = `${filePath()}.tmp`;
    writeFileSync(tmp, JSON.stringify(db()));
    renameSync(tmp, filePath());
  } catch (error) {
    console.warn(`[store] снимок не записан: ${(error as Error).message}`);
  }
}

/**
 * Запись снимка. ТЗ, заявки и портфолио пишутся сразу: остановка процесса через секунду после ответа их не теряет.
 * Сессии и события пишутся с задержкой, их много и потеря последнего события не ломает путь.
 */
function persist(now = false) {
  if (process.env.STORE_PERSIST === 'off') return;
  clearTimeout(holder.__marshrutSave);
  if (now) {
    writeSnapshot();
    return;
  }
  holder.__marshrutSave = setTimeout(writeSnapshot, 300);
}

// ---------- сессии ----------

export const getSession = (id: string): DemoSession | null => db().sessions[id] ?? null;

export function putSession(session: DemoSession): DemoSession {
  db().sessions[session.id] = session;
  persist();
  return session;
}

// ---------- карточки задач ----------

/** Карточка открывается по случайному id: ссылку можно переслать директору или сотруднику */
export const getTask = (id: string): TaskCard | null => db().tasks[id] ?? null;

export function putTask(task: TaskCard): TaskCard {
  db().tasks[task.id] = task;
  persist(true);
  return task;
}

export const listTasks = (sessionId?: string): TaskCard[] =>
  Object.values(db().tasks).filter((task) => sessionId == null || task.session_id === sessionId);

// ---------- заявки исполнителям ----------

export const getRequest = (id: string): Request | null => db().requests[id] ?? null;

/** Заявки сессии или все заявки: исполнитель в прототипе видит заявки всех сессий на своё имя */
export const listRequests = (filter: { sessionId?: string; taskId?: string; performerId?: string } = {}): Request[] =>
  Object.values(db().requests).filter(
    (request) =>
      (filter.sessionId == null || request.session_id === filter.sessionId) &&
      (filter.taskId == null || request.task_id === filter.taskId) &&
      (filter.performerId == null || request.performer_id === filter.performerId || request.mentor_id === filter.performerId),
  );

export function createRequest(request: Request): Request {
  db().requests[request.id] = request;
  persist(true);
  return request;
}

/**
 * Запись перехода с проверкой ожидаемого состояния. Возвращает false, если заявку уже перевели:
 * API отвечает 409, и двойное нажатие не даёт второго отклика и второй записи в портфолио.
 */
export function updateRequest(next: Request, expected: RequestState): boolean {
  const current = db().requests[next.id];
  if (!current || current.state !== expected) return false;
  db().requests[next.id] = next;
  persist(true);
  return true;
}

// ---------- портфолио ----------

export function addPassport(passport: Passport): Passport {
  db().passports.push(passport);
  persist(true);
  return passport;
}

/** Портфолио, которое видит сессия: сид и её собственные записи. Счёт исполнителя считается из этого набора при чтении */
export const passportsFor = (sessionId: string | null): Passport[] => [
  ...seed.passports,
  ...db().passports.filter((passport) => sessionId != null && passport.session_id === sessionId),
];

/** Все записи портфолио живых сессий: для экрана оператора */
export const livePassports = (): Passport[] => [...db().passports];

// ---------- журнал событий ----------

export function track(event: FunnelEvent): void {
  db().events.push(event);
  persist();
}

export const events = (): FunnelEvent[] => [...db().events];

// ---------- сброс ----------

/**
 * Сброс своей сессии: ТЗ, заявки и записи портфолио посетителя.
 * Журнал событий и сама сессия с каналом и вариантом входа остаются: сброс не стирает человека из замера.
 */
export function resetSession(sessionId: string): void {
  const state = db();
  for (const table of ['tasks', 'requests'] as const) {
    for (const [id, row] of Object.entries(state[table])) {
      if (row.session_id === sessionId) delete state[table][id];
    }
  }
  state.passports = state.passports.filter((passport) => passport.session_id !== sessionId);
  persist();
}

export function resetAll(): void {
  holder.__marshrutDb = emptyDb();
  persist();
}
