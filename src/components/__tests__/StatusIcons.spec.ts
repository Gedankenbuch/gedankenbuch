import { beforeEach, describe, expect, it, vi } from 'vitest'
import { shallowMount, RouterLinkStub } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import StatusIcons from '../StatusIcons.vue'
import TroubleNotice from '../TroubleNotice.vue'
import { useConfigStore } from '@/stores/config'

const backup = vi.hoisted(() => ({ state: 'ok' }))
vi.mock('@/stores/backup', () => ({ useBackupStore: () => backup }))

const options = { global: { stubs: { RouterLink: RouterLinkStub } } }
const syncIcon = () => shallowMount(StatusIcons, options).find('[data-test="sync-state"]')
const trouble = () => shallowMount(TroubleNotice, options).findComponent(RouterLinkStub)

describe('the state of safety, sync and backup in the menu', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('shows sync only with a server', () => {
    expect(syncIcon().exists()).toBe(false)
    useConfigStore().remoteUrl = 'https://couch.example/diary'
    expect(syncIcon().exists()).toBe(true)
  })

  it.each([
    ['active', 'syncing', false],
    ['paused', 'synced', false],
    ['offline', 'offline', false],
    ['error', 'syncStopped', true],
  ] as const)('sync that is %s', (status, state, isTrouble) => {
    useConfigStore().$patch({ remoteUrl: 'https://couch.example/diary', syncStatus: status })
    expect(syncIcon().attributes('data-state')).toBe(state)
    expect(trouble().exists()).toBe(isTrouble)
  })

  // Straight to it: a redirect that replaced the entry of the phone's open menu got undone
  it('leads to the page that helps', () => {
    useConfigStore().remoteUrl = 'https://couch.example/diary'
    const icons = shallowMount(StatusIcons, options).findComponent(RouterLinkStub)
    expect(icons.props('to')).toEqual({ name: 'settings', params: { page: 'sync' } })
    useConfigStore().$patch({ syncStatus: 'error' })
    expect(trouble().props('to')).toEqual({ name: 'settings', params: { page: 'sync' } })
    useConfigStore().$patch({ syncStatus: 'paused' })
    backup.state = 'failed'
    expect(trouble().props('to')).toEqual({ name: 'settings', params: { page: 'backup' } })
    backup.state = 'ok'
  })
})
