'use client';

import { useState } from 'react';
import { isSafeAvatarSrc } from '@/lib/avatar';
import { cn } from '@/lib/cn';

const SIZES = {
  xs: 'h-6 w-6 text-[9px]',
  sm: 'h-8 w-8 text-[11px]',
  md: 'h-10 w-10 text-xs',
  lg: 'h-16 w-16 text-base',
  xl: 'h-24 w-24 text-xl',
} as const;

interface AvatarProps {
  src?: string;
  initials: string;
  name?: string;
  size?: keyof typeof SIZES;
  className?: string;
}

/** Foto de perfil com fallback em iniciais (também se a imagem falhar). */
export function Avatar({ src, initials, name, size = 'sm', className }: AvatarProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const showImage = isSafeAvatarSrc(src) && failedSrc !== src;

  return (
    <span
      className={cn(
        'relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-cyan-500/25 to-emerald-500/25 font-bold text-cyan-700 ring-1 ring-cyan-500/30 dark:text-cyan-200',
        SIZES[size],
        className,
      )}
      title={name}
    >
      {showImage ? (
        // eslint-disable-next-line @next/next/no-img-element -- data URL local, sem otimização do next/image
        <img
          src={src}
          alt={name ? `Foto de ${name}` : 'Foto de perfil'}
          className="h-full w-full object-cover"
          onError={() => setFailedSrc(src ?? null)}
        />
      ) : (
        <span aria-hidden={!!name}>{(initials || 'LF').slice(0, 3)}</span>
      )}
    </span>
  );
}
