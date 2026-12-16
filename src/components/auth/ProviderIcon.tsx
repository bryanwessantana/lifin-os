import { HardDrive } from 'lucide-react';
import { cn } from '@/lib/cn';

export type ProviderIconId =
  | 'google'
  | 'microsoft'
  | 'apple'
  | 'openrouter'
  | 'demo';

export type ProviderIconSize = 'xs' | 'sm' | 'md' | 'lg';

const CONTAINER_SIZES: Record<ProviderIconSize, string> = {
  xs: 'h-6 w-6 rounded-lg',
  sm: 'h-7 w-7 rounded-lg',
  md: 'h-10 w-10 rounded-xl',
  lg: 'h-11 w-11 rounded-xl',
};

const SVG_SIZES: Record<ProviderIconSize, string> = {
  xs: 'h-3.5 w-3.5',
  sm: 'h-4 w-4',
  md: 'h-5 w-5',
  lg: 'h-5 w-5',
};

interface ProviderIconProps {
  provider: ProviderIconId;
  size?: ProviderIconSize;
  className?: string;
}

/**
 * Ícone próprio e fiel para cada provedor de autenticação / integração.
 * Adapta-se automaticamente aos temas claro e escuro mantendo alto contraste.
 */
export function ProviderIcon({
  provider,
  size = 'md',
  className,
}: ProviderIconProps) {
  const box = CONTAINER_SIZES[size];
  const svgClass = SVG_SIZES[size];

  if (provider === 'google') {
    return (
      <span
        aria-hidden="true"
        className={cn(
          'inline-flex shrink-0 items-center justify-center bg-white ring-1 ring-slate-200 dark:ring-slate-700',
          box,
          className,
        )}
      >
        <svg viewBox="0 0 24 24" className={svgClass} fill="none">
          <path
            d="M21.8 12.23c0-.71-.06-1.4-.18-2.06H12v3.9h5.49a4.69 4.69 0 0 1-2.04 3.08v2.56h3.3c1.93-1.78 3.05-4.4 3.05-7.48Z"
            fill="#4285F4"
          />
          <path
            d="M12 22c2.76 0 5.07-.91 6.76-2.47l-3.3-2.56c-.91.61-2.08.98-3.46.98-2.66 0-4.91-1.8-5.72-4.21H2.87v2.64A10 10 0 0 0 12 22Z"
            fill="#34A853"
          />
          <path
            d="M6.28 13.74A6.01 6.01 0 0 1 5.96 12c0-.6.11-1.19.32-1.74V7.62H2.87A10 10 0 0 0 2 12c0 1.61.39 3.14 1.07 4.38l3.21-2.64Z"
            fill="#FBBC05"
          />
          <path
            d="M12 6.05c1.5 0 2.85.52 3.91 1.53l2.93-2.93C17.06 2.99 14.75 2 12 2A10 10 0 0 0 2.87 7.62l3.41 2.64C7.09 7.85 9.34 6.05 12 6.05Z"
            fill="#EA4335"
          />
        </svg>
      </span>
    );
  }

  if (provider === 'microsoft') {
    return (
      <span
        aria-hidden="true"
        className={cn(
          'inline-flex shrink-0 items-center justify-center bg-white ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-700',
          box,
          className,
        )}
      >
        <svg viewBox="0 0 24 24" className={svgClass} fill="none">
          <rect x="3" y="3" width="8.5" height="8.5" fill="#F25022" />
          <rect x="12.5" y="3" width="8.5" height="8.5" fill="#7FBA00" />
          <rect x="3" y="12.5" width="8.5" height="8.5" fill="#00A4EF" />
          <rect x="12.5" y="12.5" width="8.5" height="8.5" fill="#FFB900" />
        </svg>
      </span>
    );
  }

  if (provider === 'apple') {
    return (
      <span
        aria-hidden="true"
        className={cn(
          'inline-flex shrink-0 items-center justify-center bg-slate-950 text-white ring-1 ring-slate-800 dark:bg-white dark:text-slate-950 dark:ring-slate-200',
          box,
          className,
        )}
      >
        <svg viewBox="0 0 24 24" className={svgClass} fill="currentColor">
          <path d="M16.37 12.63c-.02-2.16 1.76-3.2 1.84-3.25-1-1.47-2.57-1.67-3.12-1.69-1.31-.14-2.59.78-3.26.78-.68 0-1.71-.76-2.82-.74-1.43.02-2.76.84-3.49 2.13-1.51 2.61-.39 6.46 1.07 8.58.72 1.03 1.56 2.18 2.67 2.14 1.08-.04 1.49-.69 2.79-.69 1.3 0 1.67.69 2.8.67 1.16-.02 1.89-1.04 2.59-2.08.83-1.2 1.16-2.37 1.18-2.43-.03-.01-2.23-.86-2.25-3.42ZM14.23 6.26c.59-.72.99-1.71.88-2.71-.85.04-1.91.57-2.52 1.28-.54.63-1.02 1.65-.89 2.62.95.07 1.93-.48 2.53-1.19Z" />
        </svg>
      </span>
    );
  }

  if (provider === 'openrouter') {
    return (
      <span
        aria-hidden="true"
        className={cn(
          'inline-flex shrink-0 items-center justify-center bg-slate-900 text-cyan-400 ring-1 ring-slate-700 dark:bg-slate-800 dark:text-cyan-300',
          box,
          className,
        )}
      >
        <svg viewBox="0 0 24 24" className={svgClass} fill="none">
          <circle cx="6" cy="12" r="2.2" fill="currentColor" />
          <circle cx="18" cy="6.5" r="2.2" fill="currentColor" />
          <circle cx="18" cy="17.5" r="2.2" fill="currentColor" />
          <path
            d="M8.2 11.2L15.8 7.3M8.2 12.8L15.8 16.7"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
      </span>
    );
  }

  // demo / local
  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-flex shrink-0 items-center justify-center bg-cyan-500/12 text-cyan-700 ring-1 ring-cyan-500/30 dark:text-cyan-300',
        box,
        className,
      )}
    >
      <HardDrive className={svgClass} />
    </span>
  );
}
