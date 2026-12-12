'use client';

import { useSyncExternalStore } from 'react';

/**
 * Значение из sessionStorage как внешнее хранилище React.
 * На сервере и до гидратации возвращает undefined (ещё неизвестно), в браузере строку или null (пусто).
 */

const listeners = new Set<() => void>();

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export function writeStored(key: string, value: string | null): void {
  if (value == null) sessionStorage.removeItem(key);
  else sessionStorage.setItem(key, value);
  listeners.forEach((listener) => listener());
}

/** Стирает черновики этого браузера и сообщает экранам, что они пусты */
export function clearStored(): void {
  sessionStorage.clear();
  listeners.forEach((listener) => listener());
}

export function useStored(key: string): string | null | undefined {
  return useSyncExternalStore(
    subscribe,
    () => sessionStorage.getItem(key),
    () => undefined,
  );
}
