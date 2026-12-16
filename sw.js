var CACHE_NAME = "clemi-static-v15";

var SHELL = [
  "/",
  "/index.html",
  "/styles.css",
  "/app.js",
  "/site-config.js",
  "/products.json",
  "/assets/logo.jpeg",
  "/icon-192.png",
  "/icon-512.png",
  "/manifest.json",
  "/fidelitate/",
  "/fidelitate/index.html",
  "/fidelitate/fidelitate.css",
  "/fidelitate/qrcode.js",
  "/fidelitate/fidelitate.js",
  "/surpriza/",
  "/surpriza/index.html",
  "/surpriza/surpriza.css",
  "/surpriza/surpriza.js",
  "/robots.txt"
];

var STATIC_EXT = /\.(css|js|mjs|png|jpe?g|svg|webp|gif|ico|json|txt|woff2?)$/i;

function isHandled(url) {
  if (url.origin !== self.location.origin) {
    return false;
  }
  var path = url.pathname;
  if (path === "/api" || path.indexOf("/api/") === 0) {
    return false;
  }
  if (path === "/admin" || path.indexOf("/admin/") === 0) {
    return false;
  }
  return true;
}

function cacheKey(url) {
  return new URL(url.pathname, url.origin).href;
}

self.addEventListener("install", function (event) {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then(function (cache) {
        return Promise.all(
          SHELL.map(function (url) {
            return cache.add(new Request(url, { cache: "reload" })).catch(function () {});
          })
        );
      })
      .then(function () {
        return self.skipWaiting();
      })
  );
});

self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches
      .keys()
      .then(function (keys) {
        return Promise.all(
          keys
            .filter(function (key) {
              return key !== CACHE_NAME;
            })
            .map(function (key) {
              return caches.delete(key);
            })
        );
      })
      .then(function () {
        return self.clients.claim();
      })
  );
});

self.addEventListener("fetch", function (event) {
  var request = event.request;
  if (request.method !== "GET") {
    return;
  }

  var url;
  try {
    url = new URL(request.url);
  } catch (err) {
    return;
  }
  if (!isHandled(url)) {
    return;
  }

  var key = cacheKey(url);

  if (STATIC_EXT.test(url.pathname)) {
    event.respondWith(
      caches.open(CACHE_NAME).then(function (cache) {
        return cache.match(key).then(function (cached) {
          if (cached) {
            return cached;
          }
          return fetch(request).then(function (response) {
            if (response && response.ok) {
              cache.put(key, response.clone()).catch(function () {});
            }
            return response;
          });
        });
      })
    );
    return;
  }

  event.respondWith(
    fetch(request)
      .then(function (response) {
        if (response && response.ok) {
          var copy = response.clone();
          caches
            .open(CACHE_NAME)
            .then(function (cache) {
              return cache.put(key, copy);
            })
            .catch(function () {});
        }
        return response;
      })
      .catch(function () {
        return caches.open(CACHE_NAME).then(function (cache) {
          return cache.match(key).then(function (cached) {
            return cached || cache.match("/");
          });
        });
      })
  );
});
