'use client';

import { Loader2 } from 'lucide-react';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';
import { useLifeOs } from '@/context/LifeOsContext';
import { isLocalDemoAllowed } from '@/lib/demoMode';

/**
 * Redireciona para /login quando não há sessão autenticada.
 * - Quando o Modo Local / Demo está desativado (produção), exibe tela de carregamento
 *   enquanto valida a sessão httpOnly no servidor (sem vazar UI demo e sem hydration mismatch).
 * - Preserva `pathname` + query string (`?code=...`) no parâmetro `next` do login.
 */
export function AuthGuard({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { isHydrated, authSession } = useLifeOs();
  const allowLocalDemo = isLocalDemoAllowed();

  const checkingProdSession = !allowLocalDemo && !isHydrated;
  const blocked = isHydrated && !authSession.isAuthenticated;

  useEffect(() => {
    if (!blocked) return;
    const search = typeof window !== 'undefined' ? window.location.search : '';
    const fullTarget = `${pathname ?? '/home'}${search}`;
    const next =
      fullTarget &&
      fullTarget !== '/home' &&
      fullTarget !== '/' &&
      fullTarget.startsWith('/') &&
      !fullTarget.startsWith('//')
        ? `/login?next=${encodeURIComponent(fullTarget)}`
        : '/login';
    router.replace(next);
  }, [blocked, pathname, router]);

  if (checkingProdSession || blocked) {
    return (
      <div
        className="flex min-h-dvh items-center justify-center gap-2 text-sm text-[var(--text-secondary)]"
        role="status"
      >
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
        {checkingProdSession ? 'Verificando sessão…' : 'Redirecionando para o login…'}
      </div>
    );
  }
  return <>{children}</>;
}
