import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DOC_SECTIONS } from '@/data/docs'
import db from '@/services/db'
// Loaded up front, so that the first test doesn't have to wait for the whole app
import '@/router'

vi.mock('@/views/DocsView.vue', () => ({ default: { template: '<div />' } }))
vi.mock('@/services/db', () => ({
  default: { hasEntries: vi.fn(), hasPin: vi.fn(), getLanguage: vi.fn(), onSyncChange: vi.fn() },
}))

/** Opens the app at an address of the documentation. Without a chosen language, the address decides. */
async function open(path: string, chosen?: 'en' | 'de') {
  vi.mocked(db.getLanguage).mockImplementation(async (german) => chosen ?? (german ? 'de' : 'en'))
  vi.resetModules()
  const { default: i18n } = await import('@/i18n')
  const { default: router } = await import('@/router')
  await router.push(path)
  return { router, i18n, at: () => decodeURIComponent(router.currentRoute.value.fullPath) }
}

describe('the addresses of the documentation', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it.each(['/docs', '/docs/sync', '/docs/de', '/docs/de/sync'])('opens %s', async (path) => {
    expect((await open(path)).at()).toBe(path)
  })

  it('prefers the language chosen in the app, at the same section', async () => {
    const { en, de } = DOC_SECTIONS.sync
    expect((await open(`/docs/sync#${en}`, 'de')).at()).toBe(`/docs/de/sync#${de}`)
    expect((await open('/docs/de', 'en')).at()).toBe('/docs')
  })

  it('leads from a page that does not exist to the overview', async () => {
    expect((await open('/docs/nothing')).at()).toBe('/docs')
    expect((await open('/docs/de/nothing')).at()).toBe('/docs/de')
  })

  it('stays in the language of the app when going from page to page', async () => {
    const { router, i18n, at } = await open('/docs/de')
    i18n.global.locale.value = 'de'
    await router.push('/docs/backup')
    expect(at()).toBe('/docs/de/backup')
  })
})
