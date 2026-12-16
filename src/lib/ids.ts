let counter = 0;

/**
 * ID local para entidades criadas por ação do usuário (nunca durante o render
 * inicial, então não afeta a hidratação). Usa randomUUID quando disponível.
 */
export function createLocalId(prefix: string): string {
  counter += 1;
  const random =
    typeof globalThis.crypto?.randomUUID === 'function'
      ? globalThis.crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `${prefix}-${Date.now().toString(36)}-${counter}-${random}`;
}
