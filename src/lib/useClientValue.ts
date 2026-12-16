import { useSyncExternalStore } from 'react';

const noopSubscribe = () => () => {};

/**
 * Lê um valor só disponível no navegador (data atual, plataforma, localStorage)
 * sem divergência de hidratação: no servidor usa `serverValue`.
 * O valor precisa ser primitivo (comparação por igualdade).
 */
export function useClientValue<T extends string | number | boolean | null>(
  getValue: () => T,
  serverValue: T,
): T {
  return useSyncExternalStore(noopSubscribe, getValue, () => serverValue);
}
