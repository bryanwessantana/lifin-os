'use client';

import { useEffect, useState } from 'react';

/**
 * Controla montagem e estado visual de overlays (dialogs, drawers, popovers)
 * para permitir animações suaves de abertura E fechamento antes de desmontar.
 */
export function useAnimatedPresence(open: boolean, durationMs = 200) {
  const [mounted, setMounted] = useState(open);
  const [visible, setVisible] = useState(false);

  // Padrão React 19: deriva montagem quando `open` transita para true
  if (open && !mounted) {
    setMounted(true);
  }

  useEffect(() => {
    if (open) {
      let raf2 = 0;
      const raf1 = window.requestAnimationFrame(() => {
        raf2 = window.requestAnimationFrame(() => {
          setVisible(true);
        });
      });
      return () => {
        window.cancelAnimationFrame(raf1);
        window.cancelAnimationFrame(raf2);
      };
    }

    const raf = window.requestAnimationFrame(() => {
      setVisible(false);
    });
    const timer = window.setTimeout(() => {
      setMounted(false);
    }, durationMs);
    return () => {
      window.cancelAnimationFrame(raf);
      window.clearTimeout(timer);
    };
  }, [open, durationMs]);

  return {
    shouldRender: mounted,
    isVisible: open && visible,
  };
}
