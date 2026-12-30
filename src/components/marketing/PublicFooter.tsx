import Link from 'next/link';
import { BrandMark } from '@/components/BrandMark';

export function PublicFooter() {
  return (
    <footer className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]/70">
      <div className="mx-auto max-w-6xl px-4 pt-12 pb-10 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-4">
          <div className="space-y-3">
            <BrandMark size="sm" showWordmark />
            <p className="max-w-xs text-xs leading-relaxed text-[var(--text-muted)]">
              Sistema pessoal e empresarial de finanças, metas e rotina com assistente IA multimodal
              na nuvem.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-4 sm:gap-6 md:col-span-3">
            <div className="min-w-0 space-y-3">
              <h3 className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--text-primary)]">
                Produto
              </h3>
              <ul className="space-y-2 text-xs text-[var(--text-secondary)] sm:text-sm">
                <li>
                  <Link href="/#produto" className="transition-colors hover:text-[var(--text-primary)]">
                    Produto
                  </Link>
                </li>
                <li>
                  <Link href="/#recursos" className="transition-colors hover:text-[var(--text-primary)]">
                    Recursos
                  </Link>
                </li>
                <li>
                  <Link href="/planos" className="transition-colors hover:text-[var(--text-primary)]">
                    Preços
                  </Link>
                </li>
                <li>
                  <Link href="/sobre" className="transition-colors hover:text-[var(--text-primary)]">
                    Sobre
                  </Link>
                </li>
              </ul>
            </div>

            <div className="min-w-0 space-y-3">
              <h3 className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--text-primary)]">
                Conta
              </h3>
              <ul className="space-y-2 text-xs text-[var(--text-secondary)] sm:text-sm">
                <li>
                  <Link href="/login" className="transition-colors hover:text-[var(--text-primary)]">
                    Entrar
                  </Link>
                </li>
                <li>
                  <Link href="/login" className="transition-colors hover:text-[var(--text-primary)]">
                    Criar conta
                  </Link>
                </li>
              </ul>
            </div>

            <div className="min-w-0 space-y-3">
              <h3 className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--text-primary)]">
                Legal
              </h3>
              <ul className="space-y-2 text-xs text-[var(--text-secondary)] sm:text-sm">
                <li>
                  <Link href="/termos" className="transition-colors hover:text-[var(--text-primary)]">
                    Termos de uso
                  </Link>
                </li>
                <li>
                  <Link href="/privacidade" className="transition-colors hover:text-[var(--text-primary)]">
                    Privacidade
                  </Link>
                </li>
                <li>
                  <a
                    href="mailto:contato@lifinos.app"
                    className="transition-colors hover:text-[var(--text-primary)]"
                  >
                    Contato
                  </a>
                </li>
              </ul>
            </div>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-start justify-between gap-2 border-t border-[var(--border-subtle)] pt-6 text-xs text-[var(--text-muted)] sm:flex-row sm:items-center">
          <span>© 2026 LiFin OS. Todos os direitos reservados.</span>
          <span className="font-mono text-[11px]">Finanças · Metas · Rotina · IA</span>
        </div>
      </div>
    </footer>
  );
}
