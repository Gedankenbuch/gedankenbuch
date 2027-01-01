import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'

vi.mock('@/router', () => ({ default: { push: vi.fn() } }))

import db from '@/services/db'
import { createPassphraseSlot, encryptJson, generateKeyring } from '@/services/e2e'
import type { StoredDevice } from '@/types/device'
import { useConfigStore } from '../config'
import { useDevicesStore } from '../devices'
import { useLockStore } from '../lock'

const HOUR = 60 * 60 * 1000
const OTHER = 'devices/other'

describe('devices store', () => {
  let config: ReturnType<typeof useConfigStore>
  let store: ReturnType<typeof useDevicesStore>
  const own = async () => (await db.listDevices()).find((d) => d._id !== OTHER)

  beforeEach(async () => {
    await db.reset()
    localStorage.clear()
    vi.useFakeTimers({ toFake: ['Date'] })
    setActivePinia(createPinia())
    config = useConfigStore()
    store = useDevicesStore()
    config.syncEnabled = true
    config.syncStatus = 'paused'
  })
  afterEach(() => vi.useRealTimers())

  const encrypt = async () => {
    const keyring = await generateKeyring()
    await db.saveGlobalEncryptionSettings({
      v: 2,
      keyId: keyring.keyId,
      slots: [await createPassphraseSlot(keyring, 'secret words')],
    })
    return keyring
  }

  it('adds this device only once it syncs', async () => {
    config.syncEnabled = false
    await store.checkIn()
    expect(await db.listDevices()).toEqual([])
    config.syncEnabled = true
    config.syncStatus = 'offline'
    await store.checkIn()
    expect(await db.listDevices()).toEqual([])
    config.syncStatus = 'paused'
    await store.checkIn()
    expect(store.devices).toMatchObject([{ current: true, waiting: false }])
  })

  it('writes at most once an hour, or two devices would keep waking each other', async () => {
    await store.checkIn()
    const { _rev, addedAt } = (await own())!
    vi.setSystemTime(Date.now() + HOUR - 1000)
    await store.checkIn()
    expect((await own())!._rev).toBe(_rev)
    vi.setSystemTime(Date.now() + 2000)
    await store.checkIn()
    expect(await own()).toMatchObject({ addedAt, lastSyncAt: Date.now() })
  })

  it('keeps names given here or on another device', async () => {
    await store.checkIn()
    const id = store.devices[0].id
    await store.rename(id, ' Laptop ')
    vi.setSystemTime(Date.now() + 2 * HOUR)
    await store.checkIn()
    expect(store.devices[0].info?.name).toBe('Laptop')

    const doc = (await own())! as StoredDevice & { info: object }
    await db.putDevice({ ...doc, info: { ...doc.info, name: 'Work' } as StoredDevice['info'] })
    await store.checkIn()
    // Removed elsewhere while it still syncs: it is back, with its name
    await store.remove(id)
    expect(store.devices).toEqual([])
    await store.checkIn()
    expect(store.devices).toMatchObject([{ id, info: { name: 'Work' } }])

    await store.rename(id, '')
    vi.setSystemTime(Date.now() + 2 * HOUR)
    await store.checkIn()
    expect(store.devices[0].info?.name).toBeUndefined()
  })

  it('encrypts the names in an encrypted diary', async () => {
    await store.checkIn()
    await store.rename(store.devices[0].id, 'Laptop')
    const keyring = await encrypt()
    useLockStore().keyring = keyring
    await store.checkIn()
    expect(JSON.stringify(await own())).not.toContain('Laptop')
    expect(store.devices[0].info?.name).toBe('Laptop')

    const { _rev } = (await own())!
    await store.checkIn()
    expect((await own())!._rev).toBe(_rev)

    const sealed = await encryptJson(keyring, OTHER, { name: 'Phone', browser: 'Chrome', os: 'Android' })
    await db.putDevice({ _id: OTHER, addedAt: 1, lastSyncAt: 1, info: sealed })
    await store.load()
    expect(store.devices.map((d) => d.info?.name)).toEqual(['Laptop', 'Phone'])
    await store.rename(OTHER, 'Tablet')
    expect(store.devices[1].info?.name).toBe('Tablet')
    expect(JSON.stringify(await db.getDevice(OTHER))).not.toContain('Tablet')
  })

  it('lists a device without the passphrase, but never writes its name in the clear', async () => {
    await encrypt()
    await store.checkIn()
    expect(await own()).not.toHaveProperty('info')
    expect(store.devices).toMatchObject([{ waiting: true, info: null }])
  })

  it('leaves the list alone while the diary is locked', async () => {
    useLockStore().locked = true
    await store.checkIn()
    expect(await db.listDevices()).toEqual([])
  })
})
