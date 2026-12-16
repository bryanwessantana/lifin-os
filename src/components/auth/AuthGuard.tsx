'use client';

import { Loader2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';
import { useLifeOs } from '@/context/LifeOsContext';

/**
 * Redireciona para /login quando não há sessão. Só decide depois da hidratação:
 * antes disso o markup é idêntico ao do servidor (sem mismatch).
 */
export function AuthGuard({ children }: { children: ReactNode }) {
  const router = useRouter();
  const { isHydrated, authSession } = useLifeOs();
  const blocked = isHydrated && !authSession.isAuthenticated;

  useEffect(() => {
    if (blocked) router.replace('/login');
  }, [blocked, router]);

  if (blocked) {
    return (
      <div className="flex min-h-dvh items-center justify-center gap-2 text-sm text-[var(--text-secondary)]" role="status">
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
        Redirecionando para o login…
      </div>
    );
  }
  return <>{children}</>;
}
