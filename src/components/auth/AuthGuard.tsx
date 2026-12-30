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
  const { isSessionChecked, authSession } = useLifeOs();
  const allowLocalDemo = isLocalDemoAllowed();

  // Libera o shell assim que /api/auth/session confirma a sessão, sem esperar o bootstrap completo
  const checkingProdSession = !allowLocalDemo && !isSessionChecked;
  const blocked = isSessionChecked && !authSession.isAuthenticated;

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

  if (checkingProdSession) {
    return (
      <>
        <div
          className="fixed inset-0 z-[100] flex min-h-dvh items-center justify-center gap-2 bg-[var(--bg-canvas)] text-sm text-[var(--text-secondary)]"
          role="status"
        >
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          Verificando sessão…
        </div>
        {/* Mantém o segmento filho montado no shell estático (apenas skeleton, sem dados privados)
            para que o validador de navegação instantânea do Next.js 16 não descarte `{children}`. */}
        <div className="hidden" aria-hidden="true">
          {children}
        </div>
      </>
    );
  }

  if (blocked) {
    return (
      <div
        className="flex min-h-dvh items-center justify-center gap-2 text-sm text-[var(--text-secondary)]"
        role="status"
      >
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
        Redirecionando para o login…
      </div>
    );
  }
  return <>{children}</>;
}
