import type { ReactNode } from 'react';

/** Shell limpo das rotas de autenticação: sem sidebar/topbar, conteúdo centralizado. */
export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="relative flex min-h-dvh w-full items-center justify-center overflow-x-hidden px-4 py-8 pb-[max(2rem,env(safe-area-inset-bottom))] sm:px-6 sm:py-12">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(60rem_30rem_at_50%_-10%,rgba(6,182,212,0.14),transparent_70%),radial-gradient(40rem_24rem_at_100%_110%,rgba(16,185,129,0.10),transparent_70%)]"
      />
      {children}
    </div>
  );
}
