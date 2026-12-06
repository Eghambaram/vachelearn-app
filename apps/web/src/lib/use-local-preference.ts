'use client';

import * as React from 'react';

/*
 * A per-viewer convenience kept in this browser (a collapsed menu, a remembered layout). Read through
 * useSyncExternalStore, so the server render and first paint use the fallback and nothing is set inside an effect.
 * When storage is blocked (private window, policy) the value is kept in memory for this page only.
 */

const EVENT = 'vl-local-preference';
const memory = new Map<string, string>();

function subscribe(onChange: () => void) {
  window.addEventListener('storage', onChange);
  window.addEventListener(EVENT, onChange);
  return () => {
    window.removeEventListener('storage', onChange);
    window.removeEventListener(EVENT, onChange);
  };
}

function read(key: string, fallback: string) {
  try {
    return window.localStorage.getItem(key) ?? memory.get(key) ?? fallback;
  } catch {
    return memory.get(key) ?? fallback;
  }
}

export function useLocalPreference(
  key: string,
  fallback: string,
): [string, (value: string) => void] {
  const value = React.useSyncExternalStore(
    subscribe,
    () => read(key, fallback),
    () => fallback,
  );
  const set = React.useCallback(
    (next: string) => {
      memory.set(key, next);
      try {
        window.localStorage.setItem(key, next);
      } catch {
        // Not remembered beyond this page.
      }
      window.dispatchEvent(new Event(EVENT));
    },
    [key],
  );
  return [value, set];
}

function subscribeMotion(onChange: () => void) {
  const query = window.matchMedia('(prefers-reduced-motion: reduce)');
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}

/** True when the viewer asked for reduced motion (false on the server). */
export function usePrefersReducedMotion() {
  return React.useSyncExternalStore(
    subscribeMotion,
    () => window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    () => false,
  );
}
