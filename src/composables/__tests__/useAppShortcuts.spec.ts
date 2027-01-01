import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { overlayStack } from '@/utils/overlayStack'
import { shortcutsOpen, useAppShortcuts } from '../useAppShortcuts'
import { noticeConfirmed, setupDone } from '../useFirstUseNotice'
import { pinSetupOpen } from '../useLockDiary'

const h = vi.hoisted(() => ({
  route: { value: { name: 'timeline', meta: {} } },
  push: vi.fn(),
  addEntry: vi.fn(),
  entries: { searchOpen: false },
  lock: { locked: false, hasPin: true, lock: vi.fn() },
  dialog: { isOpen: false, cancel: vi.fn() },
}))

vi.mock('vue-router', () => ({ useRouter: () => ({ currentRoute: h.route, push: h.push }) }))
vi.mock('@/stores/entries', () => ({ useEntriesStore: () => h.entries }))
vi.mock('@/stores/lock', () => ({ useLockStore: () => h.lock }))
vi.mock('@/stores/backup', () => ({ useBackupStore: () => ({ running: false }) }))
vi.mock('@/stores/config', () => ({ useConfigStore: () => ({ syncEnabled: false }) }))
vi.mock('@/stores/dialog', () => ({ useDialogStore: () => h.dialog }))
vi.mock('../useAddEntry', () => ({ useAddEntry: () => h.addEntry }))

const toggleSidebar = vi.fn()
const toggleFocusMode = vi.fn()

async function press(init: KeyboardEventInit): Promise<KeyboardEvent> {
  const e = new KeyboardEvent('keydown', { cancelable: true, bubbles: true, ...init })
  window.dispatchEvent(e)
  await flushPromises()
  return e
}
const app = (key: string, init: KeyboardEventInit = {}) =>
  press({ key, altKey: true, shiftKey: true, ...init })

describe('useAppShortcuts', () => {
  let wrapper: ReturnType<typeof mount>

  beforeEach(() => {
    vi.clearAllMocks()
    h.route.value = { name: 'timeline', meta: {} }
    h.entries.searchOpen = false
    Object.assign(h.lock, { locked: false, hasPin: true })
    shortcutsOpen.value = false
    pinSetupOpen.value = false
    noticeConfirmed.value = true
    setupDone.value = true
    wrapper = mount({
      setup: () => useAppShortcuts({ toggleSidebar, toggleFocusMode }),
      template: '<input id="diary-search" value="old" />',
    }, { attachTo: document.body })
  })

  afterEach(() => {
    wrapper.unmount()
    overlayStack.unregister('modal')
    overlayStack.unregister('timeline-sidepanel')
  })

  it('opens search from another page and focuses the field', async () => {
    h.route.value = { name: 'gallery', meta: {} }
    const e = await press({ key: 'k', ctrlKey: true })
    expect(e.defaultPrevented).toBe(true)
    expect(h.entries.searchOpen).toBe(true)
    expect(h.push).toHaveBeenCalledWith({ name: 'timeline' })
    expect(document.activeElement?.id).toBe('diary-search')
  })

  it('does not search when the side panel stays open to keep editing', async () => {
    overlayStack.register('timeline-sidepanel', async () => {})
    await press({ key: 'k', ctrlKey: true })
    expect(h.entries.searchOpen).toBe(false)
  })

  it('creates no entry before the notice on first use is confirmed', async () => {
    noticeConfirmed.value = false
    await app('E')
    expect(h.addEntry).not.toHaveBeenCalled()
  })

  it('creates one entry while the keys are held down', async () => {
    await app('E')
    await app('E', { repeat: true })
    expect(h.addEntry).toHaveBeenCalledOnce()
  })

  it('only locks while a dialog is open', async () => {
    overlayStack.register('modal', vi.fn())
    await app('S')
    await app('E')
    expect(toggleSidebar).not.toHaveBeenCalled()
    expect(h.addEntry).not.toHaveBeenCalled()
    await app('L')
    expect(h.lock.lock).toHaveBeenCalledOnce()
  })

  it('offers to set a PIN when there is none to lock with', async () => {
    h.lock.hasPin = false
    shortcutsOpen.value = true
    await app('L')
    expect(h.lock.lock).not.toHaveBeenCalled()
    expect(pinSetupOpen.value).toBe(true)
    expect(shortcutsOpen.value).toBe(false)
  })

  it('does not offer a PIN on top of another dialog', async () => {
    h.lock.hasPin = false
    overlayStack.register('modal', vi.fn())
    await app('L')
    expect(pinSetupOpen.value).toBe(false)
  })

  it('does nothing on the lock screen', async () => {
    h.lock.locked = true
    const e = await press({ key: 'k', ctrlKey: true })
    await app('S')
    await app('E')
    expect(e.defaultPrevented).toBe(false)
    expect(h.entries.searchOpen).toBe(false)
    expect(toggleSidebar).not.toHaveBeenCalled()
    expect(h.addEntry).not.toHaveBeenCalled()
  })
})
