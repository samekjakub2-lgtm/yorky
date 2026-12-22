/// <reference lib="webworker" />
import type { PrecacheEntry, SerwistGlobalConfig } from 'serwist';
import { CacheFirst, ExpirationPlugin, Serwist } from 'serwist';

import {
  notificationOptions,
  parsePush,
  type PushType,
  pushTexts,
} from '../features/push/push-texts';

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
  }
}

declare const self: ServiceWorkerGlobalScope;

// CLAUDE.md: service worker cachuje IBA statické súbory aplikácie – nikdy odpovede API,
// stránky s osobnými údajmi ani podpísané URL fotiek. Všetko ostatné ide priamo na sieť.
const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  skipWaiting: true,
  clientsClaim: true,
  navigationPreload: false,
  runtimeCaching: [
    {
      matcher: ({ sameOrigin, url }) =>
        sameOrigin &&
        (url.pathname.startsWith('/_next/static/') || url.pathname.startsWith('/icons/')),
      handler: new CacheFirst({
        cacheName: 'static-assets',
        plugins: [new ExpirationPlugin({ maxEntries: 200, maxAgeSeconds: 30 * 24 * 60 * 60 })],
      }),
    },
  ],
});

serwist.addEventListeners();

// -----------------------------------------------------------------------------
// Web Push – payload obsahuje IBA typ udalosti a jazyk (CLAUDE.md, pravidlo 6).
// Text skladáme z prekladov (push-texts.ts); nikdy neobsahuje text správy, meno ani fotku.
// -----------------------------------------------------------------------------

const TARGETS: Record<PushType, string> = {
  message: '/chat',
  like: '/likes',
  match: '/likes',
  tap: '/likes?tab=taps',
  verification: '/profile/overenie',
  premium: '/profile',
  album_request: '/chat',
  // Service worker je verejný súbor – adresu interného panelu tu nikdy neuvádzaj.
  report: '/profile',
};

self.addEventListener('push', (event) => {
  const { type, lang } = parsePush(event.data, self.navigator.language);
  const { title, body } = pushTexts(type, lang);
  event.waitUntil(
    self.registration.showNotification(title, notificationOptions(type, body, TARGETS[type])),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url: unknown = event.notification.data?.url;
  const target = typeof url === 'string' && url.startsWith('/') ? url : '/';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      const existing = clients.find(
        (client) => new URL(client.url).origin === self.location.origin,
      );
      if (existing) {
        void existing.navigate(target);
        return existing.focus();
      }
      return self.clients.openWindow(target);
    }),
  );
});
