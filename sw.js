// BCS Tracker service worker: page = network first (short wait) then saved copy; other files = saved copy, refreshed in background.
var CACHE = 'bcs-tracker-v1';
var CORE = ['./', 'index.html', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'favicon-64.png', 'loading-logo.png'];
self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) {
    return Promise.all(CORE.map(function (u) { return c.add(new Request(u, { cache: 'reload' })).catch(function () {}); }));
  }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
function put(req, res) {
  if (res && (res.ok || res.type === 'opaque')) { var copy = res.clone(); caches.open(CACHE).then(function (c) { c.put(req, copy); }).catch(function () {}); }
  return res;
}
self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.hostname === 'www.gstatic.com' && url.pathname.indexOf('/firebasejs/') === 0) {
    e.respondWith(caches.match(req).then(function (hit) {
      var net = fetch(req).then(function (r) { return put(req, r); }).catch(function () { return hit; });
      return hit || net;
    }));
    return;
  }
  if (url.origin !== self.location.origin) return;
  if (req.mode === 'navigate' || /\/(index\.html)?$/.test(url.pathname)) {
    var started = fetch(url.href, { cache: 'no-cache', credentials: 'same-origin' }).then(function (r) { return put(req, r); });
    var quick = new Promise(function (resolve) {
      var t = setTimeout(function () { resolve(null); }, 1500);
      started.then(function (r) { clearTimeout(t); resolve(r); }, function () { clearTimeout(t); resolve(null); });
    });
    e.waitUntil(started.catch(function () {}));
    e.respondWith(quick.then(function (r) {
      if (r) return r;
      return caches.match(req, { ignoreSearch: true }).then(function (hit) {
        return hit || caches.match('index.html').then(function (h) { return h || started.catch(function () { return Response.error(); }); });
      });
    }));
    return;
  }
  e.respondWith(caches.match(req, { ignoreSearch: true }).then(function (hit) {
    var net = fetch(req).then(function (r) { return put(req, r); }).catch(function () { return null; });
    if (hit) { e.waitUntil(net); return hit; }
    return net.then(function (r) { return r || Response.error(); });
  }));
});
