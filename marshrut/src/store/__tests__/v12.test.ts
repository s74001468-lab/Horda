import { Pool } from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createMemoryStore, createPgStore, migrate, snapshotColumns, type V12Store } from '../v12';

/**
 * Один набор проверок на оба драйвера. PostgreSQL проверяется, если задана V12_TEST_DATABASE_URL:
 * тест чистит таблицы v12_* в этой базе, поэтому указывайте только временную базу.
 */
function contract(name: string, make: () => { store: V12Store; tick?: (ms: number) => void }, reset?: () => Promise<unknown>) {
  describe(name, () => {
    if (reset) beforeEach(reset);
    it('избранное: последняя запись побеждает', async () => {
      const { store } = make();
      expect(await store.getFavorites('a')).toEqual([]);
      await store.setFavorites('a', ['agro-1', 'port-2']);
      await store.setFavorites('a', ['port-2']);
      expect(await store.getFavorites('a')).toEqual(['port-2']);
      expect(await store.getFavorites('b')).toEqual([]);
    });

    it('запрос: один на посетителя, удаляется', async () => {
      const { store } = make();
      await store.putRequest('a', { v: 12, task: 'requests-assistant', request: { title: 'Первый' } });
      await store.putRequest('a', { v: 12, task: 'call-analytics', request: { title: 'Второй', contact: { phone: '+7' } } });
      const saved = await store.getRequest('a');
      expect(saved?.snapshot).toMatchObject({ task: 'call-analytics', request: { title: 'Второй' } });
      expect(Number.isNaN(Date.parse(saved?.at ?? ''))).toBe(false);
      await store.deleteRequest('a');
      expect(await store.getRequest('a')).toBeNull();
    });

    it('событие одного типа пишется не чаще раза в 30 секунд, воронка по порядку', async () => {
      const { store, tick } = make();
      await store.touchVisitor('a');
      expect(await store.addEvent('a', 'visit', null)).toBe(true);
      expect(await store.addEvent('a', 'visit', null)).toBe(false);
      expect(await store.addEvent('b', 'visit', 'agro')).toBe(true);
      expect(await store.addEvent('a', 'tasks_shown', null)).toBe(true);
      await store.addLead('a', { kind: 'engineer', name: 'Иван', phone: '+79990000000', company: '' });
      if (tick) {
        tick(31_000);
        expect(await store.addEvent('a', 'visit', null)).toBe(true);
      }
      const funnel = await store.funnel();
      expect(funnel.steps[0]).toEqual({ type: 'visit', events: tick ? 3 : 2, visitors: 2 });
      expect(funnel.steps.find((step) => step.type === 'tasks_shown')).toEqual({ type: 'tasks_shown', events: 1, visitors: 1 });
      expect(funnel.steps.map((step) => step.type).slice(0, 2)).toEqual(['visit', 'sector_entered']);
      expect(Number.isNaN(Date.parse(funnel.since))).toBe(false);
    });
  });
}

describe('поля снимка для списка заявок', () => {
  it('вынимает task, request.contact, industry, request.title', () => {
    expect(snapshotColumns({ task: 't', industry: 'agro', request: { title: 'Т', contact: { phone: '1' } } })).toEqual({
      task: 't',
      contact: '{"phone":"1"}',
      industry: 'agro',
      title: 'Т',
    });
    expect(snapshotColumns({})).toEqual({ task: null, contact: null, industry: null, title: null });
  });
});

contract('хранилище в памяти', () => {
  let now = Date.now();
  return { store: createMemoryStore(() => now), tick: (ms) => (now += ms) };
});

const url = process.env.V12_TEST_DATABASE_URL;
if (url) {
  const pool = new Pool({ connectionString: url });
  beforeAll(async () => {
    // Дважды: создание таблиц не падает на существующих
    await migrate(pool);
    await migrate(pool);
  });
  afterAll(() => pool.end());
  contract(
    'хранилище PostgreSQL',
    () => ({ store: createPgStore(pool) }),
    () => pool.query('TRUNCATE v12_visitors, v12_favorites, v12_requests, v12_leads, v12_events'),
  );
} else {
  describe.skip('хранилище PostgreSQL: задайте V12_TEST_DATABASE_URL', () => {
    it('пропущено', () => undefined);
  });
}
