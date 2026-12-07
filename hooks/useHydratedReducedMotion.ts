'use client';

import { useEffect, useState } from 'react';
import { useReducedMotion } from 'motion/react';

/**
 * Hydration-safe wrapper around motion/react's `useReducedMotion`.
 * Ensures SSR HTML and initial client hydration render identical attributes
 * before applying user reduced-motion overrides after mount.
 */
export function useHydratedReducedMotion(): boolean {
  const prefersReduced = useReducedMotion();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setMounted(true), 0);
    return () => window.clearTimeout(timer);
  }, []);

  return mounted ? Boolean(prefersReduced) : false;
}
