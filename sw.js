/* Service worker do Le' Garçom: deixa o app abrir sem internet.
   IMPORTANTE: ao trocar qualquer arquivo do app (script.js, style.css, index.html...), mude o número da VERSION.
   Todos os arquivos do app são guardados juntos a cada versão, então nunca se misturam arquivos novos com antigos.
   A versão nova fica esperando; o app mostra "Nova versão disponível" e só troca quando a pessoa tocar em Atualizar. */
const VERSION='v1.3.0';
const CACHE = 'le-garcom-v1-' + VERSION;
const SHELL = [
  './',
  'index.html',
  'script.js',
  'style.css',
  'manifest.webmanifest',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'icons/apple-touch-icon.png',
  'icons/favicon-32.png'
];

self.addEventListener('install', function (e) {
  /* cache:'reload' ignora o cache HTTP do navegador e baixa os arquivos novos de verdade */
  e.waitUntil(caches.open(CACHE).then(function (c) {
    return Promise.all(SHELL.map(function (u) {
      return fetch(new Request(u, { cache: 'reload' })).then(function (res) {
        if (!res.ok) throw new Error('falhou: ' + u);
        return c.put(u, res);
      });
    }));
  }));
});

self.addEventListener('message', function (e) {
  if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys()
      .then(function (keys) {
        return Promise.all(keys.filter(function (k) { return k.indexOf('le-garcom-v1-') === 0 && k !== CACHE; }).map(function (k) { return caches.delete(k); }));
      })
      .then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  var fontHost = url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';
  if (url.origin !== location.origin && !fontHost) return;

  if (fontHost) {
    /* fontes: usa o que tem e atualiza em segundo plano */
    e.respondWith(
      caches.match(req).then(function (hit) {
        var net = fetch(req).then(function (res) {
          if (res && (res.ok || res.type === 'opaque')) { var copy = res.clone(); caches.open(CACHE).then(function (c) { c.put(req, copy); }); }
          return res;
        }).catch(function () { return hit || Response.error(); });
        return hit || net;
      })
    );
    return;
  }

  /* arquivos do app: sempre da versão guardada; só vai à rede se faltar algo */
  e.respondWith(
    caches.match(req, { ignoreSearch: true }).then(function (hit) {
      if (hit) return hit;
      return fetch(req).then(function (res) {
        if (res && res.ok) { var copy = res.clone(); caches.open(CACHE).then(function (c) { c.put(req, copy); }); }
        return res;
      }).catch(function () {
        return req.mode === 'navigate' ? caches.match('index.html') : Response.error();
      });
    })
  );
});

/* clique na notificação de aviso: foca o app e abre na mesa do aviso */
self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  var n = e.notification.data && e.notification.data.mesa;
  var alvo = './' + (n ? '#mesa-' + n : '');
  e.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (lista) {
      for (var i = 0; i < lista.length; i++) {
        if ('focus' in lista[i]) {
          if (n && lista[i].navigate) lista[i].navigate(alvo).catch(function () {});
          return lista[i].focus();
        }
      }
      return clients.openWindow(alvo);
    })
  );
});
