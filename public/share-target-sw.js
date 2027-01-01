/**
 * Receives what other apps share with the diary (`share_target` in the web app
 * manifest, vite.config.ts). Part of the service worker, see `importScripts`.
 *
 * The share arrives as a form post. It is only put aside here, on this device,
 * and never reaches the server: the diary may be locked, and entries are
 * written by the app. src/utils/sharedContent.ts picks it up from this cache.
 */
const SHARE_PATH = '/share-target'
const SHARE_CACHE = 'shared-content'

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'POST' || new URL(request.url).pathname !== SHARE_PATH) return
  event.respondWith(receiveShare(request))
})

async function receiveShare(request) {
  try {
    // The form as it came, which keeps the names and types of the files
    const form = new Response(await request.blob(), {
      headers: { 'Content-Type': request.headers.get('Content-Type') },
    })
    const cache = await caches.open(SHARE_CACHE)
    await cache.put(`${SHARE_PATH}/${Date.now()}`, form)
  } catch (error) {
    console.error('Failed to keep shared content', error)
  }
  // 303 so that a reload doesn't share it again
  return Response.redirect('/', 303)
}
