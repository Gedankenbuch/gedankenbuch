import { flushPromises, mount, RouterLinkStub } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import de from '@/i18n/locales/de.json'
import en from '@/i18n/locales/en.json'

const push = vi.hoisted(() => vi.fn())
vi.mock('vue-router', () => ({ RouterLink: RouterLinkStub, useRouter: () => ({ push }) }))
vi.mock('@/stores/lock', () => ({ useLockStore: () => ({ hasPin: false }) }))
vi.mock('@/stores/config', () => ({ useConfigStore: () => ({ language: 'en' }) }))

/** As after a start of the app: what the device remembers is read again */
async function start() {
  vi.resetModules()
  const state = await import('@/composables/useFirstUseNotice')
  const { default: FirstUseNotice } = await import('../FirstUseNotice.vue')
  const notice = mount(FirstUseNotice)
  const click = async (name: string) => {
    await notice.get(`[data-test="notice-${name}"]`).trigger('click')
    await flushPromises()
  }
  return { ...state, notice, click }
}

describe('FirstUseNotice', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.stubGlobal('scrollTo', vi.fn())
  })

  it('has the same texts in both languages', () => {
    const shape = (texts: object): unknown =>
      Object.entries(texts).map(([k, v]) => (typeof v === 'string' ? k : [k, shape(v)]))
    expect(shape(de.notice)).toEqual(shape(en.notice))
    expect(shape(de.setup)).toEqual(shape(en.setup))
  })

  it('shows the whole disclaimer before anything else, and only once', async () => {
    const { diaryOpen, notice, click } = await start()
    expect(notice.text()).toContain('Liability')
    expect(notice.find('[data-test="notice-try"]').exists()).toBe(false)
    await click('confirm')
    expect(diaryOpen.value).toBe(false)
    expect(notice.find('[data-test="notice-try"]').exists()).toBe(true)

    const again = await start()
    expect(again.notice.find('[data-test="notice-confirm"]').exists()).toBe(false)
    expect(again.notice.find('[data-test="notice-try"]').exists()).toBe(true)
  })

  it('asks again when the disclaimer has changed since', async () => {
    localStorage.setItem('memoir_notice_confirmed', JSON.stringify({ version: 0 }))
    expect((await start()).noticeConfirmed.value).toBe(false)
  })

  it('asks nothing of those who confirmed before there was a setup', async () => {
    localStorage.setItem('memoir_notice_confirmed', JSON.stringify({ version: 1 }))
    expect((await start()).diaryOpen.value).toBe(true)
  })

  it('opens the diary to try it out, and remembers it', async () => {
    const { diaryOpen, notice, click } = await start()
    await click('confirm')
    await click('try')
    expect(notice.emitted('opened')).toHaveLength(2)
    expect(diaryOpen.value).toBe(true)

    const again = await start()
    expect(again.diaryOpen.value).toBe(true)
    expect(again.setupDone.value).toBe(false)
  })

  it('starts the setup, which goes on after a reload and remembers its steps', async () => {
    const { showSetup, diaryOpen, passStep, click } = await start()
    await click('confirm')
    await click('setup')
    expect(showSetup.value).toBe(true)
    expect(diaryOpen.value).toBe(false)
    passStep('pin')

    const again = await start()
    expect(again.showSetup.value).toBe(true)
    expect(again.passedSteps.value).toEqual(['pin'])
    again.finishSetup()
    expect(again.diaryOpen.value).toBe(true)
    expect(localStorage.getItem('memoir_trial')).toBeNull()
    expect((await start()).diaryOpen.value).toBe(true)
  })

  it('can put the setup off, but not after the trial', async () => {
    const { showSetup, diaryOpen, trialEnded, leaveSetup, click } = await start()
    await click('confirm')
    await click('setup')
    leaveSetup()
    expect(diaryOpen.value).toBe(true)
    trialEnded.value = true
    leaveSetup()
    expect(showSetup.value).toBe(true)
  })

  it('has a hint in the menu until the setup is done, which opens it', async () => {
    const { showSetup, finishSetup, click } = await start()
    const { default: TrialHint } = await import('../TrialHint.vue')
    const menu = mount(TrialHint)
    expect(menu.find('button').exists()).toBe(false)
    await click('confirm')
    await click('try')
    await menu.get('button').trigger('click')
    expect(showSetup.value).toBe(true)
    finishSetup()
    await flushPromises()
    expect(menu.find('button').exists()).toBe(false)
  })

  it('leads to the sync settings for an existing diary, and asks for the PIN they need', async () => {
    const { connecting, diaryOpen, click } = await start()
    const { pinSetupOpen } = await import('@/composables/useLockDiary')
    await click('confirm')
    await click('connect')
    expect(push).toHaveBeenCalledWith({ name: 'settings', params: { page: 'sync' } })
    expect(diaryOpen.value).toBe(true)
    expect(pinSetupOpen.value).toBe(true)
    expect(connecting.value).toBe(true)
  })

  it('leads to the backup settings to restore one', async () => {
    const { diaryOpen, click } = await start()
    await click('confirm')
    await click('restore')
    expect(push).toHaveBeenCalledWith({ name: 'settings', params: { page: 'backup' } })
    expect(diaryOpen.value).toBe(true)
  })
})
