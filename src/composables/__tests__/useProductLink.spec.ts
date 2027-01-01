import { reactive } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { confirmNotice, diaryOpen } from '../useFirstUseNotice'
import { useProductLink } from '../useProductLink'

const { replace, addDemoDiary, saveLanguage, checkHasEntries, alert } = vi.hoisted(() => ({
  replace: vi.fn(),
  addDemoDiary: vi.fn(),
  saveLanguage: vi.fn(),
  checkHasEntries: vi.fn(),
  alert: vi.fn(),
}))
const route = reactive({ path: '/', query: {} as Record<string, string | null> })
const lock = reactive({ locked: false })
const config = reactive({ language: 'en', saveLanguage })

vi.mock('vue-router', () => ({
  useRoute: () => route,
  useRouter: () => ({ replace, isReady: async () => {} }),
}))
vi.mock('@/services/demoDiary', () => ({ addDemoDiary }))
vi.mock('@/stores/config', () => ({ useConfigStore: () => config }))
vi.mock('@/stores/entries', () => ({ useEntriesStore: () => ({ checkHasEntries }) }))
vi.mock('@/stores/lock', () => ({ useLockStore: () => lock }))
vi.mock('@/stores/dialog', () => ({ useDialogStore: () => ({ alert }) }))

const follow = (query: Record<string, string | null>) => {
  route.query = query
  return useProductLink()()
}

describe('links from the product page', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    checkHasEntries.mockResolvedValue(false)
    addDemoDiary.mockResolvedValue(undefined)
    saveLanguage.mockImplementation(async (language: string) => void (config.language = language))
    lock.locked = false
    config.language = 'en'
    route.path = '/'
  })

  it('keep the language', async () => {
    await follow({ start: null, lang: 'de' })
    expect(saveLanguage).toHaveBeenCalledWith('de')
    expect(addDemoDiary).not.toHaveBeenCalled()
    expect(replace).toHaveBeenCalledWith({ path: '/', query: { start: null } })
  })

  it('ignore a language there is not', async () => {
    await follow({ lang: 'xx' })
    expect(saveLanguage).not.toHaveBeenCalled()
  })

  it('change nothing in a diary that exists', async () => {
    checkHasEntries.mockResolvedValue(true)
    await follow({ start: null, samples: null, lang: 'de' })
    expect(saveLanguage).not.toHaveBeenCalled()
    expect(addDemoDiary).not.toHaveBeenCalled()
  })

  it('add no samples while the diary is locked', async () => {
    lock.locked = true
    await follow({ start: null, samples: null })
    expect(addDemoDiary).not.toHaveBeenCalled()
  })

  it('say so if the samples cannot be loaded', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    addDemoDiary.mockRejectedValueOnce(new Error('offline'))
    await follow({ start: null, samples: null })
    expect(alert).toHaveBeenCalledWith(expect.stringContaining('sample entries'))
  })

  it('add samples, and open the diary after the disclaimer without asking how to start', async () => {
    await follow({ start: null, samples: null, lang: 'de' })
    expect(addDemoDiary).toHaveBeenCalledWith('de')
    expect(diaryOpen.value).toBe(false)
    confirmNotice()
    expect(diaryOpen.value).toBe(true)
  })
})
