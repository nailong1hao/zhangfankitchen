/* 掌饭小厨 Service Worker v3：在线热更新 + 精确缓存边界 + MediaPipe 离线加速 */
const SW_CACHE_VERSION = 'v3';
const PAGES_CACHE = `zhangfan-pages-${SW_CACHE_VERSION}`;
const STATIC_HASHED_CACHE = `zhangfan-static-hashed-${SW_CACHE_VERSION}`;
const MEDIA_CACHE = `zhangfan-media-${SW_CACHE_VERSION}`;
const MEDIAPIPE_CACHE = `zhangfan-mediapipe-${SW_CACHE_VERSION}`;
const META_CACHE = `zhangfan-meta-${SW_CACHE_VERSION}`;
const KEEP_CACHES = new Set([
  PAGES_CACHE,
  STATIC_HASHED_CACHE,
  MEDIA_CACHE,
  MEDIAPIPE_CACHE,
  META_CACHE,
]);

const OFFLINE_URL = '/offline.html';
const BUILD_ID_META_KEY = '/__zf_sw_build_id__';
const MAX_HASHED_ENTRIES = 80;
const MAX_MEDIA_ENTRIES = 60;

function createOfflineResponse(message, contentType = 'text/plain; charset=utf-8') {
  return new Response(message, {
    status: 503,
    statusText: 'Service Unavailable',
    headers: { 'Content-Type': contentType },
  });
}

async function trimCache(cacheName, maxEntries) {
  try {
    const cache = await caches.open(cacheName);
    const keys = await cache.keys();
    if (keys.length <= maxEntries) return;
    const excess = keys.length - maxEntries;
    await Promise.all(keys.slice(0, excess).map((req) => cache.delete(req)));
  } catch {
    // 忽略裁剪异常
  }
}

// 重新写入离线兜底页（安装、清缓存、版本切换后都要保证它在）
async function recacheOfflinePage() {
  try {
    const pagesCache = await caches.open(PAGES_CACHE);
    await pagesCache.add(new Request(OFFLINE_URL, { cache: 'reload' }));
  } catch {
    // 当前断网时忽略，下次安装/清理时再补
  }
}

async function syncBuildVersionFromResponse(response) {
  try {
    const data = await response.clone().json();
    const remoteBuildId = typeof data?.buildId === 'string' ? data.buildId : '';
    if (!remoteBuildId) return;

    const metaCache = await caches.open(META_CACHE);
    const prevResp = await metaCache.match(BUILD_ID_META_KEY);
    const prevBuildId = prevResp ? await prevResp.text() : '';

    if (prevBuildId && prevBuildId !== remoteBuildId) {
      await Promise.all([
        caches.delete(PAGES_CACHE),
        caches.delete(STATIC_HASHED_CACHE),
        caches.delete(MEDIA_CACHE),
      ]);
      await recacheOfflinePage();
      await metaCache.put(BUILD_ID_META_KEY, new Response(remoteBuildId));
      return;
    }

    if (!prevBuildId) {
      await metaCache.put(BUILD_ID_META_KEY, new Response(remoteBuildId));
    }
  } catch {
    // 忽略版本校验异常
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(recacheOfflinePage());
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
  const replyPort = event.ports && event.ports[0] ? event.ports[0] : null;
  if (data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
  if (data.type === 'CLEAR_PAGES_CACHE') {
    // 清理页面缓存后立即重新缓存离线兜底页，不影响独立 META_CACHE 中的 buildId
    event.waitUntil(
      caches
        .delete(PAGES_CACHE)
        .then(() => recacheOfflinePage())
        .finally(() => {
          replyPort?.postMessage({ ok: true });
        })
    );
  }
  if (data.type === 'CLEAR_ALL_WEB_CACHES') {
    event.waitUntil(
      Promise.all([
        caches.delete(PAGES_CACHE),
        caches.delete(STATIC_HASHED_CACHE),
        caches.delete(MEDIA_CACHE),
      ])
        .then(() => recacheOfflinePage())
        .finally(() => {
          replyPort?.postMessage({ ok: true });
        })
    );
  }
  if (data.type === 'RECACHE_OFFLINE_PAGE') {
    event.waitUntil(
      recacheOfflinePage().finally(() => {
        replyPort?.postMessage({ ok: true });
      })
    );
  }
});

self.addEventListener('fetch', (event) => {
  const { request } = event;

  // 严格放行：仅处理同源 GET 请求；绝不拦截后端 API、管理后台 /admin、展示站 /site、APK 下载 /downloads、视频 Range 流
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (
    url.pathname.startsWith('/api/') ||
    url.pathname === '/admin' ||
    url.pathname.startsWith('/admin/') ||
    url.pathname === '/site' ||
    url.pathname.startsWith('/site/') ||
    url.pathname.startsWith('/downloads/') ||
    url.pathname.startsWith('/videos/') ||
    url.pathname.includes('/videos/')
  ) {
    return;
  }

  // 1. 版本清单与 SW 脚本：强制 Network First；若检测到 buildId 变更自动清理旧 Web 缓存
  if (url.pathname.endsWith('/version.json') || url.pathname.endsWith('/sw.js')) {
    const isSwScript = url.pathname.endsWith('/sw.js');
    event.respondWith(
      fetch(request, { cache: 'no-store' })
        .then((response) => {
          if (response && response.ok && !isSwScript) {
            event.waitUntil(syncBuildVersionFromResponse(response));
          }
          return response;
        })
        .catch(async () => {
          const cached = await caches.match(request);
          if (cached) return cached;
          if (isSwScript) {
            return createOfflineResponse('Offline', 'text/plain; charset=utf-8');
          }
          return createOfflineResponse(
            JSON.stringify({ offline: true }),
            'application/json; charset=utf-8'
          );
        })
    );
    return;
  }

  // 2. MediaPipe 模型与 WASM：Cache First，首次拉取后持久缓存，断网不抛未处理异常
  if (url.pathname.includes('/mediapipe/')) {
    event.respondWith(
      caches.open(MEDIAPIPE_CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        if (cached) return cached;
        try {
          const response = await fetch(request);
          if (response && response.status === 200) {
            await cache.put(request, response.clone());
          }
          return response;
        } catch {
          return createOfflineResponse('MediaPipe 离线资源暂不可用');
        }
      })
    );
    return;
  }

  // 3. 无内容哈希的静态视觉资源（/assets/food/*、/assets/chef/*、/assets/measure/*）：Stale-While-Revalidate + 条数上限
  // 后台校验用 cache: 'no-cache'，强制向服务端校验，避免命中浏览器 HTTP 缓存拿到旧图
  if (
    url.pathname.includes('/assets/food/') ||
    url.pathname.includes('/assets/chef/') ||
    url.pathname.includes('/assets/measure/')
  ) {
    event.respondWith(
      caches.open(MEDIA_CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        const networkPromise = fetch(request, { cache: 'no-cache' })
          .then(async (response) => {
            if (response && response.status === 200) {
              await cache.put(request, response.clone());
              event.waitUntil(trimCache(MEDIA_CACHE, MAX_MEDIA_ENTRIES));
            }
            return response;
          })
          .catch(() => null);

        if (cached) {
          event.waitUntil(networkPromise);
          return cached;
        }
        const fresh = await networkPromise;
        return fresh || createOfflineResponse('图片资源暂不可用');
      })
    );
    return;
  }

  // 4. 带内容哈希的构建静态资源（Vite JS/CSS）：Cache First + 条数上限，防止无限增长
  if (url.pathname.includes('/assets/')) {
    event.respondWith(
      caches.open(STATIC_HASHED_CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        if (cached) return cached;
        try {
          const response = await fetch(request);
          if (response && response.status === 200) {
            await cache.put(request, response.clone());
            event.waitUntil(trimCache(STATIC_HASHED_CACHE, MAX_HASHED_ENTRIES));
          }
          return response;
        } catch {
          return createOfflineResponse('静态资源暂不可用');
        }
      })
    );
    return;
  }

  // 5. 页面导航请求：Network First，规范化缓存主入口并在断网时可靠回退
  if (request.mode === 'navigate') {
    const cleanPathKey = url.pathname || '/';
    event.respondWith(
      fetch(request, { cache: 'no-cache' })
        .then((response) => {
          if (response && response.ok) {
            const copyForPath = response.clone();
            const copyForRoot = response.clone();
            event.waitUntil(
              caches.open(PAGES_CACHE).then((cache) =>
                Promise.all([
                  cache.put(cleanPathKey, copyForPath),
                  cache.put('/index.html', copyForRoot),
                ])
              )
            );
          }
          return response;
        })
        .catch(async () => {
          const cachedPage =
            (await caches.match(cleanPathKey)) ||
            (await caches.match('/index.html')) ||
            (await caches.match('/')) ||
            (await caches.match(OFFLINE_URL));
          if (cachedPage) return cachedPage;
          return createOfflineResponse('当前暂无网络连接，请联网后重试。');
        })
    );
  }
});
