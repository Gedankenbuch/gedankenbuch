import { beforeEach, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import BackupSettings from '../BackupSettings.vue'

const { store, lock, target } = vi.hoisted(() => ({
  store: {
    canUseFolder: true,
    config: null as unknown,
    download: vi.fn(async () => ({ entries: 3, seq: 7 })),
    noteDownload: vi.fn(async () => {}),
  },
  lock: { hasPin: true, encryptionEnabled: false, keyring: null as unknown },
  target: { sink: {}, done: vi.fn(), discard: vi.fn(async () => {}) },
}))
vi.mock('@/stores/lock', () => ({ useLockStore: () => lock }))
vi.mock('@/stores/backup', () => ({ useBackupStore: () => store }))
vi.mock('@/composables/useTimeLocale', () => ({ useTimeLocale: () => ({ value: 'en' }) }))
vi.mock('@/utils/saveFile', () => ({ openSaveTarget: async () => target }))

const open = () =>
  mount(BackupSettings, { global: { stubs: { EncryptionSetup: true, RestoreBackup: true } } })

beforeEach(() => vi.clearAllMocks())

it('offers a backup only once the diary is encrypted', async () => {
  Object.assign(lock, { encryptionEnabled: false, keyring: null })
  const wrapper = open()
  expect(wrapper.findComponent({ name: 'EncryptionSetup' }).exists()).toBe(true)
  expect(wrapper.find('[data-test=download-backup]').exists()).toBe(false)
  expect(wrapper.find('[data-test=choose-folder]').exists()).toBe(false)
})

it('downloads without asking for anything, also before a folder is chosen', async () => {
  Object.assign(lock, { encryptionEnabled: true, keyring: {} })
  const wrapper = open()
  expect(wrapper.findComponent({ name: 'EncryptionSetup' }).exists()).toBe(false)
  expect(wrapper.find('[data-test=choose-folder]').exists()).toBe(true)
  await wrapper.get('[data-test=download-backup]').trigger('click')
  await flushPromises()
  expect(store.download).toHaveBeenCalledOnce()
  expect(target.done).toHaveBeenCalledOnce()
  expect(store.noteDownload).toHaveBeenCalledWith(7)
})
