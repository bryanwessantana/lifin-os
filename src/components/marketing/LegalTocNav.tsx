'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { cn } from '@/lib/cn';

export interface LegalTocItem {
  id: string;
  label: string;
}

interface LegalTocNavProps {
  toc: LegalTocItem[];
  siblingHref: string;
  siblingLabel: string;
}

export function LegalTocNav({ toc, siblingHref, siblingLabel }: LegalTocNavProps) {
  const [activeId, setActiveId] = useState<string>(() => toc[0]?.id ?? '');

  useEffect(() => {
    if (toc.length === 0) return;
    const ids = toc.map((item) => item.id);
    const elements = ids
      .map((id) => document.getElementById(id))
      .filter((el): el is HTMLElement => el !== null);

    if (elements.length === 0) return;

    const visibleIds = new Set<string>();

    const updateActiveByGeometry = () => {
      // Se chegou ao fim da página, ativa a última seção
      const scrollBottom = window.scrollY + window.innerHeight;
      const docHeight = document.documentElement.scrollHeight;
      if (docHeight - scrollBottom < 48) {
        setActiveId(ids[ids.length - 1]);
        return;
      }

      // Prioriza a primeira seção atualmente visível no observador
      for (const id of ids) {
        if (visibleIds.has(id)) {
          setActiveId(id);
          return;
        }
      }

      // Fallback determinístico: última seção cujo topo já passou da navbar (120px)
      let current = ids[0];
      for (const el of elements) {
        if (el.getBoundingClientRect().top <= 130) {
          current = el.id;
        }
      }
      setActiveId(current);
    };

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            visibleIds.add(entry.target.id);
          } else {
            visibleIds.delete(entry.target.id);
          }
        }
        updateActiveByGeometry();
      },
      {
        rootMargin: '-96px 0px -55% 0px',
        threshold: [0, 0.25],
      },
    );

    for (const el of elements) {
      observer.observe(el);
    }

    window.addEventListener('scroll', updateActiveByGeometry, { passive: true });
    return () => {
      observer.disconnect();
      window.removeEventListener('scroll', updateActiveByGeometry);
    };
  }, [toc]);

  const handleClick = (e: React.MouseEvent<HTMLAnchorElement>, id: string) => {
    e.preventDefault();
    const target = document.getElementById(id);
    setActiveId(id);
    if (target) {
      const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      target.scrollIntoView({
        behavior: prefersReduced ? 'auto' : 'smooth',
        block: 'start',
      });
      window.history.replaceState(null, '', `#${id}`);
    }
  };

  return (
    <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-[var(--shadow-card)]">
      <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
        Neste documento
      </p>
      <nav aria-label="Índice da página" className="mt-3 space-y-1">
        {toc.map((item) => {
          const isActive = activeId === item.id;
          return (
            <a
              key={item.id}
              href={`#${item.id}`}
              aria-current={isActive ? 'location' : undefined}
              onClick={(e) => handleClick(e, item.id)}
              className={cn(
                'block rounded-lg border-l-2 px-2.5 py-1.5 text-xs transition-colors',
                isActive
                  ? 'border-cyan-500 bg-cyan-500/12 font-semibold text-cyan-700 dark:bg-cyan-500/15 dark:text-cyan-300'
                  : 'border-transparent font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]',
              )}
            >
              {item.label}
            </a>
          );
        })}
      </nav>

      <div className="mt-4 border-t border-[var(--border-subtle)] pt-3">
        <Link
          href={siblingHref}
          className="block rounded-lg px-2.5 py-1.5 text-xs font-semibold text-cyan-700 transition-colors hover:bg-cyan-500/10 dark:text-cyan-400"
        >
          Ler {siblingLabel} →
        </Link>
      </div>
    </div>
  );
}
