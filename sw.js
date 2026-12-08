// sw.js Pwa - 生产级防死锁安全版

const CACHE_NAME = 'Pwa.LhcKjZb8.V1.A7';

const mandatoryFiles = [
  '/',
  '/index.html',
  '/tj.html',
  '/manifest.json',
  '/manifest_tj.json',
  '/js/pwa-manager.js',
  '/js/lottery-analysis.js',
  '/js/app.js',
  '/js/gongju.js',
  '/js/tj.js',
  '/sound.mp3'
];

self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      return Promise.all(
        mandatoryFiles.map(function (url) {
          // 加上 cache: 'reload' 确保安装新 SW 时强制从服务器拉取最新文件，不读浏览器 HTTP 旧缓存
          return fetch(url, { cache: 'reload' })
            .then(function (response) {
              if (response && response.ok) {
                return cache.put(url, response);
              }
            })
            .catch(function () {});
        })
      );
    })
  );
});

self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET') return;
  const requestUrl = new URL(e.request.url);
  if (!requestUrl.protocol.startsWith('http')) return;

  // 1. 接口与 WebSocket 请求直接放行
  const isApiOrJsonData =
    requestUrl.pathname.includes('/api/') ||
    requestUrl.pathname.includes('/ws/') ||
    requestUrl.pathname.includes('ajax') ||
    requestUrl.search.includes('ping_cache_bypass') ||
    (e.request.headers.get('accept') && e.request.headers.get('accept').includes('application/json'));
  if (isApiOrJsonData) return;

  // 2. PWA 守护脚本采用【网络优先 (NetworkFirst)】，确保更新机制永远保持最新
  if (requestUrl.pathname.endsWith('/pwa-manager.js')) {
    e.respondWith(
      fetch(e.request, { cache: 'no-cache' })
        .then(function (networkResponse) {
          if (networkResponse && networkResponse.ok) {
            const copy = networkResponse.clone();
            caches.open(CACHE_NAME).then(function (cache) {
              cache.put(e.request, copy);
            });
          }
          return networkResponse;
        })
        .catch(function () {
          return caches.match(e.request);
        })
    );
    return;
  }

  // 3. 静态资源（含动态 import 的 gongju.js、lottery-analysis.js 等）采用缓存优先
  const isStaticResource =
    requestUrl.pathname.endsWith('.js') ||
    requestUrl.pathname.endsWith('.css') ||
    /\.(png|jpg|jpeg|gif|ico|svg|webp)$/i.test(requestUrl.pathname);

  if (isStaticResource) {
    e.respondWith(
      caches.match(e.request).then(function (cacheResponse) {
        return (
          cacheResponse ||
          fetch(e.request).then(function (networkResponse) {
            if (networkResponse && networkResponse.ok) {
              const responseToCache = networkResponse.clone();
              caches.open(CACHE_NAME).then(function (cache) {
                cache.put(e.request, responseToCache);
              });
            }
            return networkResponse;
          })
        );
      })
    );
    return;
  }

  // 4. HTML 页面导航（修复了未克隆响应流的 Bug）
  if (e.request.mode === 'navigate') {
    e.respondWith(
      caches.match(e.request).then(function (cacheResponse) {
        const fetchPromise = fetch(e.request)
          .then(function (networkResponse) {
            if (networkResponse && networkResponse.ok) {
              const copy = networkResponse.clone(); // ✅ 修复：必须先克隆再存入缓存
              caches.open(CACHE_NAME).then(function (cache) {
                cache.put(e.request, copy);
              });
            }
            return networkResponse;
          })
          .catch(function () {});

        return cacheResponse || fetchPromise;
      }).catch(function () {
        return caches.match('/index.html');
      })
    );
  }
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys()
      .then(function (keys) {
        return Promise.all(
          keys.map(function (key) {
            if (key !== CACHE_NAME) {
              return caches.delete(key);
            }
          })
        );
      })
      .then(function () {
        return self.clients.claim();
      })
  );
});

self.addEventListener('message', function (e) {
  if (e.data && e.data.action === 'skipWaiting') {
    self.skipWaiting();
  }
});
