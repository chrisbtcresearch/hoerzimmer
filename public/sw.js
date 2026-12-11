/* Hörzimmer service worker.
   The app shell is precached. Audio is stored only when the reader downloads a book,
   in the cache named "book-audio-v3". Safari sends Range requests for MP3s; those are
   sliced from the stored file so lock-screen seeking still works offline.
   The build replaces the empty PRECACHE list with the real dist files. */
const SHELL = 'hoerzimmer-shell-v10'
const AUDIO = 'book-audio-v3'
const BASE = '/hoerzimmer'
const PRECACHE = []

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(SHELL)
      await Promise.all(
        PRECACHE.map(async (url) => {
          try {
            const response = await fetch(url, { cache: 'reload' })
            if (response.ok) await cache.put(url, response)
          } catch {
            // One missing file should not keep the shell from installing.
          }
        }),
      )
      await self.skipWaiting()
    })(),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(SHELL)
      const keep = new Set(PRECACHE)
      const keys = await cache.keys()
      await Promise.all(
        keys.map(async (request) => {
          const path = new URL(request.url).pathname
          if (!keep.has(path) && !keep.has(request.url)) await cache.delete(request)
        }),
      )
      const names = await caches.keys()
      await Promise.all(
        names
          .filter((name) => {
            if (name.startsWith('hoerzimmer-shell-') && name !== SHELL) return true
            // Drop earlier book downloads. The files kept the same names, so the
            // previous cache would keep serving the old Blink recordings.
            if (name === 'book-audio') return true
            return name.startsWith('book-audio-') && name !== AUDIO
          })
          .map((name) => caches.delete(name)),
      )
      await self.clients.claim()
    })(),
  )
})

self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return
  if (!url.pathname.startsWith(`${BASE}/`) && url.pathname !== BASE) return
  if (url.pathname === `${BASE}/sw.js`) return

  if (request.headers.get('X-Hoerzimmer-Download') === '1') {
    event.respondWith(fetch(request))
    return
  }

  if (url.pathname.startsWith(`${BASE}/audio/`)) {
    event.respondWith(audioResponse(request))
    return
  }

  if (request.mode === 'navigate') {
    event.respondWith(networkFirst(request, true))
    return
  }

  if (/\.(?:js|css|woff2|png|svg|json|webmanifest|ico)$/.test(url.pathname)) {
    event.respondWith(staleWhileRevalidate(request))
  }
})

async function audioResponse(request) {
  const cache = await caches.open(AUDIO)
  const hit = await cache.match(request.url)
  if (hit) return withRange(hit, request)
  try {
    return await fetch(request)
  } catch {
    return new Response('offline', { status: 503, statusText: 'Offline' })
  }
}

async function withRange(response, request) {
  const header = request.headers.get('range')
  if (!header) return response
  const match = /bytes=(\d+)-(\d*)/.exec(header)
  if (!match) return response
  const buffer = await response.arrayBuffer()
  const size = buffer.byteLength
  const start = Number(match[1])
  if (!Number.isFinite(start) || start >= size) {
    return new Response(null, {
      status: 416,
      headers: { 'Content-Range': `bytes */${size}` },
    })
  }
  const end = Math.min(match[2] ? Number(match[2]) : size - 1, size - 1)
  const slice = buffer.slice(start, end + 1)
  return new Response(slice, {
    status: 206,
    statusText: 'Partial Content',
    headers: {
      'Content-Type': response.headers.get('Content-Type') || 'audio/mpeg',
      'Content-Length': String(slice.byteLength),
      'Content-Range': `bytes ${start}-${end}/${size}`,
      'Accept-Ranges': 'bytes',
    },
  })
}

async function networkFirst(request, navigation) {
  const cache = await caches.open(SHELL)
  try {
    const fresh = await fetch(request)
    if (fresh.ok) {
      await cache.put(request, fresh.clone())
      if (navigation) {
        await cache.put(`${BASE}/`, fresh.clone())
        await cache.put(`${BASE}/index.html`, fresh.clone())
      }
    }
    return fresh
  } catch {
    const cached =
      (await cache.match(request)) ||
      (navigation ? (await cache.match(`${BASE}/`)) || (await cache.match(`${BASE}/index.html`)) : undefined)
    if (cached) return cached
    return new Response('offline', { status: 503, statusText: 'Offline' })
  }
}

async function staleWhileRevalidate(request) {
  const cache = await caches.open(SHELL)
  const cached = await cache.match(request)
  const network = fetch(request)
    .then(async (response) => {
      if (response.ok) await cache.put(request, response.clone())
      return response
    })
    .catch(() => undefined)
  if (cached) {
    void network
    return cached
  }
  const fresh = await network
  if (fresh) return fresh
  return new Response('offline', { status: 503, statusText: 'Offline' })
}
