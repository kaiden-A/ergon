/* ERGON service worker: app-shell precache, runtime caching, offline fallback. */
const SW_VERSION = "v1";
const SHELL_CACHE = `ergon-shell-${SW_VERSION}`;
const RUNTIME_CACHE = `ergon-runtime-${SW_VERSION}`;
const OFFLINE_FALLBACK = "/";

const APP_ROUTES = [
  "/",
  "/workspace",
  "/my-tasks",
  "/board",
  "/timeline",
  "/planning",
  "/approvals",
  "/insights",
  "/achievements",
  "/settings",
];

const STATIC_ASSETS = [
  "/manifest.webmanifest",
  "/icon.svg",
  "/apple-icon.png",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/icon-maskable-192.png",
  "/icons/icon-maskable-512.png",
];

const ASSET_PATTERN = /\/_next\/static\/[^\s"'`<>\\]+/g;

function collectAssetUrls(text, filter) {
  const urls = new Set();
  const matches = text.match(ASSET_PATTERN) || [];
  for (const raw of matches) {
    const url = raw.replace(/&amp;/g, "&").replace(/[),;]+$/, "");
    if (!url) continue;
    if (filter && !filter(url)) continue;
    urls.add(url);
  }
  return [...urls];
}

function isCacheable(response) {
  return Boolean(response && response.ok && response.type === "basic");
}

async function cacheAssets(cache, urls) {
  const discovered = new Set();
  await Promise.allSettled(
    urls.map(async (url) => {
      try {
        if (await cache.match(url)) return;
        const response = await fetch(new Request(url, { cache: "reload" }));
        if (!isCacheable(response)) return;
        const contentType = response.headers.get("content-type") || "";
        if (contentType.includes("text/css")) {
          const css = await response.clone().text();
          for (const media of collectAssetUrls(css)) {
            if (media.includes("/_next/static/media/")) discovered.add(media);
          }
        }
        await cache.put(url, response);
      } catch {
        // One missing chunk should never block installation.
      }
    }),
  );
  return [...discovered];
}

async function precache() {
  const cache = await caches.open(SHELL_CACHE);
  const assetUrls = new Set(STATIC_ASSETS);

  // Warm-up pass: during `next dev`, the first request to each route triggers a
  // compile that can rename shared chunks. Compiling everything before we
  // snapshot HTML keeps each cached document aligned with its cached assets.
  // Run it one route at a time so a dev server is never compiling ten routes at once.
  for (const route of APP_ROUTES) {
    try {
      const response = await fetch(
        new Request(new URL(route, self.location.origin), {
          cache: "no-store",
          headers: { Accept: "text/html" },
        }),
      );
      await response.arrayBuffer();
    } catch {
      // Ignore warm-up failures; the caching pass below handles offline-readiness.
    }
  }

  await Promise.allSettled(
    APP_ROUTES.map(async (route) => {
      try {
        const response = await fetch(
          new Request(new URL(route, self.location.origin), {
            cache: "reload",
            headers: { Accept: "text/html" },
          }),
        );
        if (!isCacheable(response)) return;
        const html = await response.clone().text();
        for (const url of collectAssetUrls(html)) assetUrls.add(url);
        await cache.put(new URL(route, self.location.origin).href, response);
      } catch {
        // Route will still be cached on the next successful visit.
      }
    }),
  );

  const media = await cacheAssets(cache, [...assetUrls]);
  if (media.length > 0) await cacheAssets(cache, media);
}

async function notifyClients(message) {
  const clients = await self.clients.matchAll({
    includeUncontrolled: true,
    type: "window",
  });
  for (const client of clients) client.postMessage(message);
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      await precache();
      // Activate only after the app shell is ready so the first offline check is accurate.
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keep = new Set([SHELL_CACHE, RUNTIME_CACHE]);
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => key.startsWith("ergon-") && !keep.has(key))
          .map((key) => caches.delete(key)),
      );
      await self.clients.claim();
      await notifyClients({ type: "ERGON_OFFLINE_READY", offlineReady: true });
    })(),
  );
});

self.addEventListener("message", (event) => {
  const data = event.data;
  if (!data || typeof data !== "object") return;

  if (data.type === "ERGON_PWA_PING") {
    const port = event.ports && event.ports[0];
    event.waitUntil(
      (async () => {
        const cache = await caches.open(SHELL_CACHE);
        const offlineReady = Boolean(await cache.match(OFFLINE_FALLBACK));
        const reply = { type: "ERGON_PWA_PONG", version: SW_VERSION, offlineReady };
        if (port) port.postMessage(reply);
        else if (event.source && "postMessage" in event.source) {
          event.source.postMessage(reply);
        }
      })(),
    );
    return;
  }

  if (data.type === "ERGON_SKIP_WAITING") {
    event.waitUntil(self.skipWaiting());
  }
});

function isBypassed(url) {
  if (url.pathname === "/sw.js") return true;
  if (url.pathname.startsWith("/api/")) return true;
  if (url.pathname.startsWith("/__nextjs")) return true;
  if (url.pathname.startsWith("/_next/webpack-hmr")) return true;
  if (
    url.pathname.startsWith("/_next/static/") &&
    /\.(hot-update\.(js|json)|map)$/.test(url.pathname)
  ) {
    return true;
  }
  return false;
}

function isRscRequest(request, url) {
  return (
    request.headers.get("RSC") === "1" ||
    request.headers.has("Next-Router-Prefetch") ||
    url.searchParams.has("_rsc")
  );
}

async function handleNavigate(request, url) {
  const shell = await caches.open(SHELL_CACHE);
  const runtime = await caches.open(RUNTIME_CACHE);
  const pathname = url.pathname.endsWith("/") && url.pathname !== "/"
    ? url.pathname.replace(/\/+$/, "")
    : url.pathname;
  const cleanKey = new URL(pathname, self.location.origin).href;

  try {
    const response = await fetch(request);
    if (isCacheable(response)) {
      shell.put(cleanKey, response.clone()).catch(() => {});
    }
    return response;
  } catch {
    const cached =
      (await shell.match(cleanKey)) ||
      (await runtime.match(cleanKey)) ||
      (await shell.match(cleanKey, { ignoreSearch: true })) ||
      (await shell.match(OFFLINE_FALLBACK));
    if (cached) return cached;
    return new Response(
      "You're offline and ERGON hasn't been cached on this device yet. Reconnect once to finish installing.",
      {
        status: 503,
        headers: { "Content-Type": "text/plain; charset=utf-8" },
      },
    );
  }
}

async function cacheFirst(request) {
  const shell = await caches.open(SHELL_CACHE);
  const runtime = await caches.open(RUNTIME_CACHE);
  const cached =
    (await shell.match(request, { ignoreSearch: true })) ||
    (await runtime.match(request, { ignoreSearch: true }));
  if (cached) return cached;
  try {
    const response = await fetch(request);
    if (isCacheable(response)) {
      runtime.put(request, response.clone()).catch(() => {});
    }
    return response;
  } catch {
    return new Response("", { status: 504, statusText: "Offline" });
  }
}

async function networkFirst(request) {
  const runtime = await caches.open(RUNTIME_CACHE);
  const shell = await caches.open(SHELL_CACHE);
  try {
    const response = await fetch(request);
    if (isCacheable(response)) {
      runtime.put(request, response.clone()).catch(() => {});
    }
    return response;
  } catch {
    const cached =
      (await runtime.match(request, { ignoreSearch: true })) ||
      (await shell.match(request, { ignoreSearch: true }));
    if (cached) return cached;
    return new Response("", { status: 504, statusText: "Offline" });
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (isBypassed(url)) return;

  if (request.mode === "navigate") {
    event.respondWith(handleNavigate(request, url));
    return;
  }

  // Next.js falls back to a full browser navigation when an RSC fetch fails,
  // which then lands in handleNavigate above and is served from the app shell.
  if (isRscRequest(request, url)) return;

  const { pathname } = url;
  if (
    pathname.startsWith("/_next/static/media/") ||
    pathname.startsWith("/icons/") ||
    pathname === "/apple-icon.png" ||
    pathname === "/icon.svg"
  ) {
    event.respondWith(cacheFirst(request));
    return;
  }

  if (pathname.startsWith("/_next/static/") || pathname === "/manifest.webmanifest") {
    event.respondWith(networkFirst(request));
  }
});
