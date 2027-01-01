import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { activateUpdate, findUpdate } from '../serviceWorkerUpdate'

class FakeWorker extends EventTarget {
  postMessage = vi.fn()
  constructor(public state: ServiceWorkerState) {
    super()
  }
  become(state: ServiceWorkerState) {
    this.state = state
    this.dispatchEvent(new Event('statechange'))
  }
}

const registration = (parts: object) =>
  ({
    update: vi.fn().mockResolvedValue(undefined),
    ...parts,
  }) as unknown as ServiceWorkerRegistration

beforeEach(() => void vi.useFakeTimers())
afterEach(() => void vi.useRealTimers())

describe('activateUpdate', () => {
  it('reloads once the new version is active, without waiting for a new controller', async () => {
    const worker = new FakeWorker('installed')
    const reload = vi.fn()
    const done = activateUpdate(registration({ waiting: worker }), reload)
    expect(worker.postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' })
    await vi.advanceTimersByTimeAsync(100)
    expect(reload).not.toHaveBeenCalled()
    worker.become('activated')
    await done
    expect(reload).toHaveBeenCalledOnce()
  })

  it('reloads if another tab has already applied the update', async () => {
    const reload = vi.fn()
    await activateUpdate(registration({ waiting: null }), reload)
    expect(reload).toHaveBeenCalledOnce()
  })

  it('reloads after a while if the new version does not take over', async () => {
    const reload = vi.fn()
    const done = activateUpdate(registration({ waiting: new FakeWorker('installed') }), reload)
    await vi.advanceTimersByTimeAsync(5_000)
    await done
    expect(reload).toHaveBeenCalledOnce()
  })
})

describe('findUpdate', () => {
  it('waits for the download before it answers', async () => {
    const worker = new FakeWorker('installing')
    const reg = registration({ installing: worker, waiting: null }) as { waiting: unknown }
    const found = findUpdate(reg as ServiceWorkerRegistration)
    await vi.advanceTimersByTimeAsync(1_000)
    reg.waiting = worker
    worker.become('installed')
    expect(await found).toBe(true)
  })

  it('finds a version that took over at once because no page used the old one', async () => {
    const worker = new FakeWorker('installing')
    const found = findUpdate(registration({ active: {}, installing: worker, waiting: null }))
    await vi.advanceTimersByTimeAsync(0)
    worker.become('activated')
    expect(await found).toBe(true)
  })

  it('finds nothing if there is no new version', async () => {
    expect(await findUpdate(registration({ installing: null, waiting: null }))).toBe(false)
  })
})
