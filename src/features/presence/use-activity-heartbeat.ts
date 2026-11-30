'use client';

import { useEffect } from 'react';

import { touchActivity } from '@/features/presence/actions';

/** Ako často klient hlási aktivitu (server aj tak zapisuje max. raz za 4 min). */
export const HEARTBEAT_INTERVAL_MS = 4 * 60_000;

/** Čas posledného hlásenia – iba v pamäti (nie localStorage), spoločný pre celú appku. */
let lastSentAt = 0;

function beat() {
  if (document.visibilityState !== 'visible') return;
  const now = Date.now();
  // Malá rezerva, aby oneskorený časovač nepreskočil celý interval.
  if (now - lastSentAt < HEARTBEAT_INTERVAL_MS - 10_000) return;
  lastSentAt = now;
  // Chyba (napr. offline) nevadí – skúsime pri ďalšom intervale. Nič nelogujeme.
  void touchActivity().catch(() => {
    lastSentAt = 0;
  });
}

/**
 * Hlási aktivitu pri otvorení appky, pri návrate do popredia a potom každé 4 minúty,
 * iba kým je appka viditeľná.
 */
export function useActivityHeartbeat() {
  useEffect(() => {
    beat();
    const interval = window.setInterval(beat, HEARTBEAT_INTERVAL_MS);
    document.addEventListener('visibilitychange', beat);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', beat);
    };
  }, []);
}

export function ActivityHeartbeat() {
  useActivityHeartbeat();
  return null;
}
