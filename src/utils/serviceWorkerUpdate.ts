/** Resolves once the worker reaches one of the states, or after the timeout. */
function reaches(worker: ServiceWorker, states: ServiceWorkerState[], timeout: number) {
  return new Promise<void>((resolve) => {
    const done = () => {
      clearTimeout(timer)
      worker.removeEventListener('statechange', check)
      resolve()
    }
    const check = () => states.includes(worker.state) && done()
    const timer = setTimeout(done, timeout)
    worker.addEventListener('statechange', check)
    check()
  })
}

/**
 * Asks the server for a new version and waits until it is downloaded.
 * True if one is ready to be applied.
 */
export async function findUpdate(registration: ServiceWorkerRegistration): Promise<boolean> {
  const hadVersion = !!registration.active
  await registration.update()
  const worker = registration.installing
  // update() resolves when the download starts, not when it is complete
  if (worker) await reaches(worker, ['installed', 'activated', 'redundant'], 60_000)
  if (registration.waiting) return true
  // With no page under the old version's control, the new one doesn't wait
  return hadVersion && (worker?.state === 'activating' || worker?.state === 'activated')
}

/**
 * Lets the downloaded version take over, then reloads.
 *
 * It always reloads. The plugin's own update function reloads only if the
 * browser reports a new controller, which it doesn't for a page without one
 * (after a hard reload, or on the very first visit), or if another tab has
 * already applied the update. The button then did nothing.
 */
export async function activateUpdate(
  registration: ServiceWorkerRegistration | undefined,
  reload: () => void,
): Promise<void> {
  const worker = registration?.waiting
  if (worker) {
    worker.postMessage({ type: 'SKIP_WAITING' })
    await reaches(worker, ['activated', 'redundant'], 5_000)
  }
  reload()
}
