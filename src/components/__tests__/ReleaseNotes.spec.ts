import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import ReleaseNotes from '../ReleaseNotes.vue'
import UpdateNotice from '../UpdateNotice.vue'
import { newestRelease } from '@/selfHost'
import { readServedRelease, releaseNotes, updateAvailable } from '@/release'
import { changelog } from '@/utils/changelog'

const { applyUpdate } = vi.hoisted(() => ({ applyUpdate: vi.fn() }))
vi.mock('@/pwa', () => ({ applyUpdate }))

const NEW = {
  version: '2999.01.01.0000 (abc1234)',
  changelog: [
    changelog[0],
    { date: '2999-01-01', changes: [{ type: 'new' as const, en: 'Flying cars', de: 'Autos' }] },
  ],
}
const notes = (of: 'current' | 'new') =>
  mount(ReleaseNotes, { props: { of }, global: { stubs: { teleport: true } } })

describe('a newer version', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json(NEW)))
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    updateAvailable.value = false
    newestRelease.value = null
    releaseNotes.value = null
    applyUpdate.mockReset()
  })

  it('that is downloaded can be installed, and shows only what is new in it', async () => {
    const notice = mount(UpdateNotice)
    expect(notice.find('[data-test="update-notice"]').exists()).toBe(false)
    updateAvailable.value = true
    await readServedRelease()
    await nextTick()
    expect(notice.text()).toContain('2999.01.01.0000')
    await notice.get('[data-test="new-version"]').trigger('click')
    expect(releaseNotes.value).toBe('new')

    const wrapper = notes('new')
    expect(wrapper.text()).toContain('Flying cars')
    expect(wrapper.text()).not.toContain(changelog[0].changes[0].en)
    await wrapper.get('[data-test="update-now"]').trigger('click')
    expect(applyUpdate).toHaveBeenCalledOnce()
  })

  it('that the server lacks comes with the command for it', async () => {
    newestRelease.value = NEW
    const notice = mount(UpdateNotice)
    expect(notice.find('[data-test="update-now"]').exists()).toBe(false)
    expect(notice.text()).toContain('2999.01.01.0000')
    expect(notes('new').text()).toContain('docker compose exec web update')
  })

  it('leaves the notes of the installed version as they are', () => {
    newestRelease.value = NEW
    const wrapper = notes('current')
    expect(wrapper.text()).toContain(changelog[0].changes[0].en)
    expect(wrapper.text()).not.toContain('Flying cars')
  })
})
