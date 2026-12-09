'use client';

import { useSyncExternalStore } from 'react';
import { useReducedMotion } from 'motion/react';

const emptySubscribe = () => () => {};

/**
 * Hydration-safe mount detector using React's useSyncExternalStore.
 * Guaranteed false during SSR and initial client hydration, then true after commit.
 */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
}

/**
 * Hydration-safe wrapper around motion/react's `useReducedMotion`.
 * Ensures SSR HTML and initial client hydration render identical attributes
 * before applying user reduced-motion overrides after mount.
 */
export function useHydratedReducedMotion(): boolean {
  const prefersReduced = useReducedMotion();
  const hydrated = useHydrated();

  return hydrated ? Boolean(prefersReduced) : false;
}
