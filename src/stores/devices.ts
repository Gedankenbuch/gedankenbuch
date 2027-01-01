import { computed, ref, watch } from 'vue'
import { defineStore } from 'pinia'
import db from '@/services/db'
import { decryptJson, encryptJson, isEncryptedValue } from '@/services/e2e'
import { DEVICE_NAMESPACE, type DeviceInfo, type StoredDevice } from '@/types/device'
import { detectDevice } from '@/utils/deviceInfo'
import { useConfigStore } from './config'
import { useLockStore } from './lock'

/** Every update syncs to all devices, so they are kept rare */
const UPDATE_MS = 60 * 60 * 1000
const CHECK_MS = 10 * 60 * 1000
/** Not in the database, so a device keeps its place in the list after a reset */
const STORAGE_KEY = 'memoir_device'

export interface Device {
  id: string
  addedAt: number
  lastSyncAt: number
  /** Null if it can't be read */
  info: DeviceInfo | null
  /** Syncs the encrypted diary, but nobody has entered the passphrase there */
  waiting: boolean
  current: boolean
}

type LocalDevice = { id: string; name?: string }

function readLocal(): LocalDevice {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as LocalDevice | null
    if (saved?.id) return saved
  } catch {
    // Start over with a new id
  }
  const device = { id: DEVICE_NAMESPACE + crypto.randomUUID() }
  localStorage.setItem(STORAGE_KEY, JSON.stringify(device))
  return device
}

const sameInfo = (a: DeviceInfo | null, b: DeviceInfo) =>
  !!a && a.name === b.name && a.browser === b.browser && a.os === b.os && a.model === b.model

/** The devices that sync this diary. Each one keeps its own document up to date. */
export const useDevicesStore = defineStore('devices', () => {
  const config = useConfigStore()
  const lock = useLockStore()

  const loaded = ref<Device[]>([])
  const currentId = ref('')
  /** This device first, then the ones that synced last */
  const devices = computed(() =>
    [...loaded.value].sort(
      (a, b) => Number(b.current) - Number(a.current) || b.lastSyncAt - a.lastSyncAt,
    ),
  )

  async function open(doc: StoredDevice): Promise<DeviceInfo | null> {
    if (!isEncryptedValue(doc.info)) return (doc.info as DeviceInfo | undefined) ?? null
    if (!lock.keyring) return null
    try {
      return await decryptJson<DeviceInfo>(lock.keyring, doc._id, doc.info)
    } catch {
      // Encrypted with a key the diary no longer uses; that device will renew it
      return null
    }
  }

  /** Undefined while the diary is encrypted and this device has no key. */
  async function seal(id: string, info: DeviceInfo): Promise<StoredDevice['info']> {
    // The store may not have noticed yet that the diary synced here is encrypted
    if (!lock.encryptionEnabled && !(await db.getGlobalEncryptionSettings())) return info
    return lock.keyring ? await encryptJson(lock.keyring, id, info) : undefined
  }

  async function load() {
    currentId.value = readLocal().id
    const docs = await db.listDevices()
    loaded.value = await Promise.all(
      docs.map(async (doc) => ({
        id: doc._id,
        addedAt: doc.addedAt,
        lastSyncAt: doc.lastSyncAt,
        info: await open(doc),
        waiting: doc.info === undefined,
        current: doc._id === currentId.value,
      })),
    )
  }

  let running: Promise<void> | null = null
  /** Notes that this device syncs, if that was not done within the last hour. */
  function checkIn(): Promise<void> {
    running ??= update().finally(() => {
      running = null
    })
    return running
  }

  async function update() {
    // Without the keys of a locked diary the name could not be stored
    if (!config.syncEnabled || config.syncStatus !== 'paused' || lock.locked) return
    const local = readLocal()
    const doc = await db.getDevice(local.id)
    const known = doc ? await open(doc) : null
    // Another device may have renamed this one
    const name = known ? known.name : local.name
    const info: DeviceInfo = { ...(await detectDevice()), ...(name ? { name } : {}) }
    if (name !== local.name) saveLocalName(name)

    const sealed = await seal(local.id, info)
    const outdated =
      isEncryptedValue(doc?.info) !== isEncryptedValue(sealed) ||
      (sealed !== undefined && !sameInfo(known, info))
    const now = Date.now()
    if (doc && !outdated && now - doc.lastSyncAt < UPDATE_MS) return
    await db.putDevice({
      _id: local.id,
      ...(doc?._rev ? { _rev: doc._rev } : {}),
      addedAt: doc?.addedAt ?? now,
      lastSyncAt: now,
      ...(sealed ? { info: sealed } : {}),
    })
    await load()
  }

  function saveLocalName(name: string | undefined) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ id: readLocal().id, name }))
  }

  /** An empty name goes back to the model or browser. */
  async function rename(id: string, name: string) {
    const doc = await db.getDevice(id)
    const info = doc && (await open(doc))
    if (!info) return
    const renamed: DeviceInfo = { ...info, name: name.trim() || undefined }
    const sealed = await seal(id, renamed)
    if (!sealed) return
    await db.putDevice({ ...doc, info: sealed })
    if (id === readLocal().id) saveLocalName(renamed.name)
    await load()
  }

  /** Only takes it off the list: if the device syncs again, it is back. */
  async function remove(id: string) {
    await db.deleteDevice(id)
    await load()
  }

  let started = false
  /** Call once the config and lock stores are loaded. */
  function start() {
    if (started) return
    started = true
    const failed = (e: unknown) => console.warn('Failed to update the device list', e)
    const check = () => void checkIn().catch(failed)

    watch([() => config.syncStatus, () => lock.keyring, () => lock.locked], check, {
      immediate: true,
    })
    // An open diary can stay in sync for days without a change
    setInterval(check, CHECK_MS)
    watch(
      () => lock.keyring,
      () => void load().catch(failed),
      { immediate: true },
    )
    db.onSyncChange((change) => {
      if ((change.direction as string) !== 'pull') return
      if (change.change?.docs?.some((d) => d._id.startsWith(DEVICE_NAMESPACE))) {
        load().catch(failed)
      }
    })
  }

  return { devices, load, checkIn, rename, remove, start }
})
