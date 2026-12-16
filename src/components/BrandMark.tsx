import { cn } from '@/lib/cn';

export type BrandMarkSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

const SIZE_CLASSES: Record<BrandMarkSize, string> = {
  xs: 'h-5 w-5 rounded-md',
  sm: 'h-6 w-6 rounded-lg',
  md: 'h-8 w-8 rounded-xl',
  lg: 'h-10 w-10 rounded-xl',
  xl: 'h-12 w-12 rounded-2xl',
};

const WORDMARK_CLASSES: Record<BrandMarkSize, string> = {
  xs: 'text-xs',
  sm: 'text-sm',
  md: 'text-sm',
  lg: 'text-base',
  xl: 'text-xl',
};

interface BrandMarkProps {
  size?: BrandMarkSize;
  showWordmark?: boolean;
  subtitle?: string;
  className?: string;
}

/**
 * Símbolo oficial do LiFin OS:
 * Monograma geométrico minimalista combinando estrutura ("L") e progresso ("F" / pulso ascendente).
 */
export function BrandMark({
  size = 'md',
  showWordmark = false,
  subtitle,
  className,
}: BrandMarkProps) {
  return (
    <span className={cn('inline-flex items-center gap-2.5 select-none', className)}>
      <span
        className={cn(
          'relative inline-flex shrink-0 items-center justify-center bg-gradient-to-br from-cyan-500 to-emerald-500 text-slate-950 shadow-sm ring-1 ring-inset ring-white/25',
          SIZE_CLASSES[size],
        )}
        aria-hidden="true"
      >
        <svg
          viewBox="0 0 32 32"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="h-[68%] w-[68%]"
        >
          {/* Pilar vertical e base estrutural (L) */}
          <path
            d="M8 7.5V23.5H23.5"
            stroke="currentColor"
            strokeWidth="3.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Traço intermediário ascendente (F / evolução) */}
          <path
            d="M14 17.5L18.5 13L23.5 13"
            stroke="currentColor"
            strokeWidth="2.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Nó de meta alcançada */}
          <circle cx="23.5" cy="8.5" r="2.5" fill="currentColor" />
        </svg>
      </span>

      {showWordmark && (
        <span className="min-w-0 leading-tight">
          <span
            className={cn(
              'block truncate font-bold tracking-tight text-[var(--text-primary)]',
              WORDMARK_CLASSES[size],
            )}
          >
            LiFin <span className="text-cyan-600 dark:text-cyan-400">OS</span>
          </span>
          {subtitle && (
            <span className="block truncate text-[10px] font-medium text-[var(--text-muted)]">
              {subtitle}
            </span>
          )}
        </span>
      )}
    </span>
  );
}
