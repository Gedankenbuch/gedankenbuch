import { getPhotoImage, type ImmichAuth } from './immich'

/** About one screen: more would slow down the ones in sight */
const MAX_AT_ONCE = 16
const MAX_KEPT = 600

/**
 * Thumbnails seen so far. In memory only: the browser's cache would leave
 * pictures on the device that can be read while the diary is locked.
 */
const kept = new Map<string, Blob>()

let running = 0
let waiting: { distance: number; start: () => void }[] = []

function startNearest(): void {
  waiting.sort((a, b) => a.distance - b.distance)
  for (const { start } of waiting.splice(0, MAX_AT_ONCE - running)) {
    running++
    start()
  }
}

function waitForTurn(distance: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const turn = {
      distance,
      start: () => {
        signal.removeEventListener('abort', leave)
        resolve()
      },
    }
    const leave = () => {
      waiting = waiting.filter((other) => other !== turn)
      reject(signal.reason)
    }
    waiting.push(turn)
    signal.addEventListener('abort', leave, { once: true })
    // Later, as thumbnails come into sight together but in any order
    setTimeout(startNearest)
  })
}

/**
 * Those with the smallest distance to what is in sight come first. Aborting
 * takes a thumbnail that is no longer needed out of the queue.
 */
export async function getThumbnail(
  auth: ImmichAuth,
  id: string,
  distance: number,
  signal: AbortSignal,
): Promise<Blob> {
  const known = kept.get(id)
  if (known) return known
  signal.throwIfAborted()
  await waitForTurn(distance, signal)
  try {
    const image = await getPhotoImage(auth, id, 'thumbnail', signal)
    signal.throwIfAborted()
    if (kept.size >= MAX_KEPT) kept.delete(kept.keys().next().value!)
    kept.set(id, image)
    return image
  } finally {
    running--
    startNearest()
  }
}

export function forgetThumbnails(): void {
  kept.clear()
}
