import { useEffect, useState } from 'react';

/**
 * Tracks `prefers-reduced-motion` reactively. Reading `matchMedia` once at
 * mount isn't enough because users can flip the OS setting mid-session.
 *
 * Also re-syncs on `visibilitychange` to handle cross-browser quirks where
 * backgrounded tabs (older Safari, Chrome on Android low-power) may throttle
 * or skip `change` event delivery — without this, a user who toggles
 * "Reduce motion" while the tab is backgrounded would see animations resume
 * on tab-return until another render forced a re-read.
 *
 * Returns `false` in non-browser environments (SSR, jsdom without
 * matchMedia) so callers don't have to special-case them.
 */
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
    try {
      // matchMedia can throw in exotic environments (very old browsers, certain
      // test runners with partial DOM polyfills); defensive fallback to no-reduce.
      return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch {
      return false;
    }
  });
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    let mq: MediaQueryList;
    try {
      // matchMedia can throw in exotic environments; defensive fallback to no-reduce.
      mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    } catch {
      return;
    }
    const sync = () => setReduced(mq.matches);
    mq.addEventListener('change', sync);
    document.addEventListener('visibilitychange', sync);
    return () => {
      mq.removeEventListener('change', sync);
      document.removeEventListener('visibilitychange', sync);
    };
  }, []);
  return reduced;
}
