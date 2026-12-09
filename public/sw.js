/* 掌饭小厨 Service Worker：在线热更新 + MediaPipe / SQLite WASM / 本地视频缓存 */
const PAGES_CACHE = 'zhangfan-pages-v1';
const STATIC_CACHE = 'zhangfan-static-v1';
const MEDIAPIPE_CACHE = 'zhangfan-mediapipe-v1';
const SQLITE_CACHE = 'zhangfan-sqlite-v1';
const VIDEOS_CACHE = 'zhangfan-videos-v1';
const KEEP_CACHES = new Set([
  PAGES_CACHE,
  STATIC_CACHE,
  MEDIAPIPE_CACHE,
  SQLITE_CACHE,
  VIDEOS_CACHE,
]);
const OFFLINE_URL = '/offline.html';

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(PAGES_CACHE)
      .then((cache) => cache.add(new Request(OFFLINE_URL, { cache: 'reload' })))
      .catch(() => undefined)
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.map((key) => {
            if (!KEEP_CACHES.has(key)) {
              return caches.delete(key);
            }
            return Promise.resolve(false);
          })
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  const data = event.data;
  if (!data || typeof data !== 'object') return;
  if (data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
  if (data.type === 'CLEAR_PAGES_CACHE') {
    event.waitUntil(caches.delete(PAGES_CACHE));
  }
});

self.addEventListener('fetch', (event) => {
  const { request } = event;

  // 仅拦截同源 GET 请求，绝不拦截跨源 AI API 等外部接口
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // 1. 版本清单与 SW 脚本：强制 Network First 且跳过 HTTP 缓存
  if (url.pathname.endsWith('/version.json') || url.pathname.endsWith('/sw.js')) {
    event.respondWith(
      fetch(request, { cache: 'no-store' }).catch(() => caches.match(request))
    );
    return;
  }

  // 2. MediaPipe 模型与 WASM：Cache First，首次拉取后持久缓存
  if (url.pathname.includes('/mediapipe/')) {
    event.respondWith(
      caches.open(MEDIAPIPE_CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        if (cached) return cached;
        const response = await fetch(request);
        if (response && response.status === 200) {
          cache.put(request, response.clone());
        }
        return response;
      })
    );
    return;
  }

  // 2.5 sql.js SQLite WASM 引擎资产：Cache First，首次拉取后持久缓存
  if (url.pathname.includes('/sqlite/')) {
    event.respondWith(
      caches.open(SQLITE_CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        if (cached) return cached;
        const response = await fetch(request);
        if (response && response.status === 200) {
          cache.put(request, response.clone());
        }
        return response;
      })
    );
    return;
  }

  // 2.6 本地示范做菜视频资源：稳定缓存（跳过 Range 206 写入异常）
  if (url.pathname.includes('/videos/')) {
    if (request.headers.has('range')) {
      event.respondWith(
        fetch(request).catch(async () => {
          const cached = await caches.match(url.pathname);
          return (
            cached ||
            new Response(null, {
              status: 503,
              statusText: 'Video Offline',
            })
          );
        })
      );
      return;
    }
    event.respondWith(
      caches.open(VIDEOS_CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        if (cached) return cached;
        const response = await fetch(request);
        if (response && response.status === 200) {
          cache.put(request, response.clone());
        }
        return response;
      })
    );
    return;
  }

  // 3. 带内容哈希的构建静态资源：Cache First
  if (url.pathname.includes('/assets/')) {
    event.respondWith(
      caches.open(STATIC_CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        if (cached) return cached;
        const response = await fetch(request);
        if (response && response.ok) {
          cache.put(request, response.clone());
        }
        return response;
      })
    );
    return;
  }

  // 4. 页面导航请求：Network First，有网即拿最新热更新，断网回退缓存或离线页
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request, { cache: 'no-cache' })
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(PAGES_CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(async () => {
          const cachedPage = await caches.match(request);
          if (cachedPage) return cachedPage;
          const cachedRoot = await caches.match('/index.html');
          if (cachedRoot) return cachedRoot;
          const offlineFallback = await caches.match(OFFLINE_URL);
          if (offlineFallback) return offlineFallback;
          return new Response('当前暂无网络连接，请联网后重试。', {
            status: 503,
            headers: { 'Content-Type': 'text/plain; charset=utf-8' },
          });
        })
    );
  }
});
