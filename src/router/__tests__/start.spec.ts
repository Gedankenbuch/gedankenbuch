import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import db from '@/services/db'

const { leaveFor } = vi.hoisted(() => ({ leaveFor: vi.fn() }))
vi.mock('../productSite', () => ({ leaveFor }))
vi.mock('@/services/db', () => ({
  default: {
    hasEntries: vi.fn(),
    hasPin: vi.fn(),
    getLanguage: vi.fn(async (german?: boolean) => (german ? 'de' : 'en')),
    onSyncChange: vi.fn(),
  },
}))

/** Opens the app at an address and returns where it ends up */
async function open(address = '/') {
  vi.resetModules()
  const { default: router } = await import('@/router')
  await router.push(address)
  return router.currentRoute.value
}

describe('the start of the app', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
    leaveFor.mockReset().mockReturnValue(true)
    vi.mocked(db.hasEntries).mockResolvedValue(false)
    vi.mocked(db.hasPin).mockResolvedValue(false)
  })

  it('sends newcomers to the product page, in their language', async () => {
    expect((await open()).matched).toEqual([])
    expect(leaveFor).toHaveBeenLastCalledWith('https://www.gedankenbuch.app/')
    vi.mocked(db.getLanguage).mockResolvedValueOnce('de')
    await open()
    expect(leaveFor).toHaveBeenLastCalledWith('https://www.gedankenbuch.app/de')
  })

  it('starts directly where nobody is sent away, as on a self-hosted copy', async () => {
    leaveFor.mockReturnValue(false)
    expect((await open()).name).toBe('timeline')
    expect((await open('/product')).name).toBe('timeline')
    expect((await open('/impressum')).name).toBe('timeline')
  })

  it('stays for those who come from the product page', async () => {
    expect((await open('/?start&lang=de')).name).toBe('timeline')
    expect(leaveFor).not.toHaveBeenCalled()
  })

  it('stays for those who agreed to the notice, even before their first entry', async () => {
    localStorage.setItem('memoir_notice_confirmed', '{"version":1}')
    expect((await open()).name).toBe('timeline')
    expect(leaveFor).not.toHaveBeenCalled()
  })

  it('stays with a diary, and with a PIN, so that the lock screen shows even if it is empty', async () => {
    vi.mocked(db.hasEntries).mockResolvedValue(true)
    expect((await open()).name).toBe('timeline')
    vi.mocked(db.hasEntries).mockResolvedValue(false)
    vi.mocked(db.hasPin).mockResolvedValue(true)
    expect((await open()).name).toBe('timeline')
    expect(leaveFor).not.toHaveBeenCalled()
  })

  it.each([
    ['/product', '/'],
    ['/de', '/de'],
    ['/imprint', '/imprint'],
    ['/impressum', '/impressum'],
  ])('leads the old address %s to %s of the new site', async (from, to) => {
    await open(from)
    expect(leaveFor).toHaveBeenCalledWith(`https://www.gedankenbuch.app${to}`)
  })
})
