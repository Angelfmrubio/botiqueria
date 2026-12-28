/* La Botiquería — service worker: funciona sin conexión */

const CACHE = 'botiqueria-v1';
const ARCHIVOS = [
  './',
  './index.html',
  './estilos.css',
  './app.js',
  './manifest.webmanifest',
  './icono.svg',
  './icono-192.png',
  './icono-512.png'
];

self.addEventListener('install', function (ev) {
  ev.waitUntil(
    caches.open(CACHE).then(function (c) {
      return c.addAll(ARCHIVOS);
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (ev) {
  ev.waitUntil(
    caches.keys().then(function (claves) {
      return Promise.all(claves.map(function (k) {
        if (k !== CACHE) return caches.delete(k);
        return null;
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (ev) {
  const peticion = ev.request;
  if (peticion.method !== 'GET') return;
  const url = new URL(peticion.url);
  if (url.origin !== self.location.origin) return;

  ev.respondWith(
    caches.match(peticion, { ignoreSearch: true }).then(function (guardado) {
      if (guardado) {
        fetch(peticion).then(function (red) {
          if (red && red.status === 200) {
            caches.open(CACHE).then(function (c) { c.put(peticion, red.clone()); });
          }
        }).catch(function () {});
        return guardado;
      }
      return fetch(peticion).then(function (red) {
        if (red && red.status === 200) {
          const copia = red.clone();
          caches.open(CACHE).then(function (c) { c.put(peticion, copia); });
        }
        return red;
      }).catch(function () {
        return caches.match('./index.html');
      });
    })
  );
});

self.addEventListener('notificationclick', function (ev) {
  ev.notification.close();
  ev.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (lista) {
      for (const cliente of lista) {
        if ('focus' in cliente) return cliente.focus();
      }
      if (self.clients.openWindow) return self.clients.openWindow('./');
      return null;
    })
  );
});
