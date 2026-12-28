/**
 * Controla se o Modo Local / Demo (`localStorage`) é permitido no ambiente atual.
 *
 * Regra:
 * - `NEXT_PUBLIC_ALLOW_LOCAL_DEMO=true`  -> permitido explicitamente
 * - `NEXT_PUBLIC_ALLOW_LOCAL_DEMO=false` ou variável ausente -> bloqueado (padrão)
 */
export function isLocalDemoAllowed(
  envValue: string | undefined = process.env.NEXT_PUBLIC_ALLOW_LOCAL_DEMO,
): boolean {
  return envValue?.trim().toLowerCase() === 'true';
}
