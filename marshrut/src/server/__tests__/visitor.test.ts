import { beforeEach, describe, expect, it, vi } from 'vitest';

/** Кука посетителя: подменяем next/headers, как будто запрос пришёл с этой кукой или без неё */
const jar = new Map<string, string>();
vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { name, value: jar.get(name) } : undefined),
    set: (name: string, value: string) => void jar.set(name, value),
  }),
  headers: async () => new Headers(),
}));

const { visitor, VISITOR_COOKIE } = await import('../visitor');
const { takeModelSlot } = await import('../session');

beforeEach(() => jar.clear());

describe('посетитель и право на модель', () => {
  it('без куки посетитель новый (fresh), с той же кукой уже нет: маршруты модели зовут её только при fresh false', async () => {
    const first = await visitor();
    expect(first.fresh).toBe(true);
    expect(jar.get(VISITOR_COOKIE)).toBe(first.id);
    const again = await visitor();
    expect(again).toEqual({ id: first.id, fresh: false });
  });

  it('кука чужого вида считается отсутствующей', async () => {
    jar.set(VISITOR_COOKIE, 'не-uuid');
    expect((await visitor()).fresh).toBe(true);
  });

  it('слот модели: второй одновременный запрос посетителя получает отказ, после освобождения снова можно', () => {
    const slot = takeModelSlot('v12:test-visitor');
    expect(slot?.allowModel).toBe(true);
    expect(takeModelSlot('v12:test-visitor')).toBeNull();
    slot?.release(1);
    const next = takeModelSlot('v12:test-visitor');
    expect(next).not.toBeNull();
    next?.release(0);
  });
});
