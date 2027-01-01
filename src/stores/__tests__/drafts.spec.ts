import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { webcrypto } from 'node:crypto'
import { setDraftProtection, useDraftsStore, type DraftProtection } from '../drafts'
import { encrypt } from '@/services/crypto'
import db from '@/services/db'

vi.stubGlobal('crypto', webcrypto as unknown as Crypto)

const fake = vi.hoisted(() => ({ payload: null as string | null }))

vi.mock('@/services/db', () => ({
  default: {
    getDrafts: vi.fn(async () => fake.payload),
    saveDrafts: vi.fn(async (p: string) => {
      fake.payload = p
    }),
    clearDrafts: vi.fn(async () => {
      fake.payload = null
    }),
  },
}))

// Stands in for the PIN key (an AES-GCM key) without the slow PIN derivation
const keys = new Map<string, Promise<CryptoKey>>()
function pinKey(pin = '1234'): Promise<CryptoKey> {
  if (!keys.has(pin)) {
    keys.set(
      pin,
      crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']),
    )
  }
  return keys.get(pin)!
}

describe('drafts store', () => {
  let unregisters: (() => void)[] = []

  beforeEach(() => {
    setActivePinia(createPinia())
    fake.payload = null
    unregisters.forEach((u) => u())
    unregisters = []
  })

  const register = (...args: Parameters<ReturnType<typeof useDraftsStore>['register']>) => {
    const unregister = useDraftsStore().register(...args)
    unregisters.push(unregister)
    return unregister
  }

  it('round-trips open edits through an encrypted local doc', async () => {
    const drafts = useDraftsStore()
    const key = await pinKey()
    register('entries/a', () => ({ entryId: 'entries/a', title: 'New title' }))
    register('entries/b', () => ({ entryId: 'entries/b', content: '<p>secret words</p>' }))
    register('entries/c', () => null)

    await drafts.stash(key)
    expect(fake.payload).toBeTruthy()
    expect(atob(fake.payload!)).not.toContain('secret words')

    await drafts.restore(key)
    expect(Object.keys(drafts.restored).sort()).toEqual(['entries/a', 'entries/b'])
    expect(drafts.restored['entries/a'].title).toBe('New title')
    expect(drafts.restored['entries/a'].content).toBeUndefined()
    expect(drafts.restored['entries/b'].content).toBe('<p>secret words</p>')
    // Kept until saved or discarded, in case the app closes first
    expect(fake.payload).toBeTruthy()
  })

  it('reads the editors synchronously, before the lock unmounts them', async () => {
    const drafts = useDraftsStore()
    let content: string | undefined = '<p>typed</p>'
    register('entries/a', () => (content ? { entryId: 'entries/a', content } : null))
    const key = await pinKey()
    const done = drafts.stash(key)
    content = undefined // the editor is gone right after lock()
    await done
    await drafts.restore(key)
    expect(drafts.restored['entries/a'].content).toBe('<p>typed</p>')
  })

  it('writes nothing without a PIN key', async () => {
    const drafts = useDraftsStore()
    register('entries/a', () => ({ entryId: 'entries/a', content: '<p>x</p>' }))
    await drafts.stash(null)
    expect(fake.payload).toBeNull()
  })

  it('discards drafts it cannot decrypt', async () => {
    const drafts = useDraftsStore()
    register('entries/a', () => ({ entryId: 'entries/a', content: '<p>x</p>' }))
    await drafts.stash(await pinKey('1111'))
    await drafts.restore(await pinKey('2222'))
    expect(drafts.restored).toEqual({})
    expect(fake.payload).toBeNull()
  })

  it('drops drafts older than 30 days and malformed ones', async () => {
    const drafts = useDraftsStore()
    const key = await pinKey()
    const old = Date.now() - 31 * 24 * 60 * 60 * 1000
    fake.payload = await encrypt(
      key,
      JSON.stringify({
        v: 1,
        drafts: [
          { entryId: 'entries/old', content: '<p>old</p>', savedAt: old },
          { entryId: 'entries/empty', savedAt: Date.now() },
          { entryId: 'entries/new', content: '<p>new</p>', savedAt: Date.now() },
        ],
      }),
    )
    await drafts.restore(key)
    expect(Object.keys(drafts.restored)).toEqual(['entries/new'])
  })

  it('hands a draft out once and keeps untaken ones at the next lock', async () => {
    const drafts = useDraftsStore()
    const key = await pinKey()
    register('entries/a', () => ({ entryId: 'entries/a', content: '<p>a</p>' }))
    const unregisterB = register('entries/b', () => ({ entryId: 'entries/b', content: '<p>b</p>' }))
    await drafts.stash(key)
    unregisters.forEach((u) => u())
    unregisterB()
    await drafts.restore(key)

    expect(drafts.take('entries/a')?.content).toBe('<p>a</p>')
    expect(drafts.take('entries/a')).toBeNull()

    // entries/b never mounted (e.g. far down the timeline); lock again
    await drafts.stash(key)
    await drafts.restore(key)
    expect(Object.keys(drafts.restored)).toEqual(['entries/b'])
  })

  it('points the landing route at the first restored entry, once', async () => {
    const drafts = useDraftsStore()
    const key = await pinKey()
    expect(drafts.takeLandingRoute()).toBe('/')
    register('entries/abc', () => ({ entryId: 'entries/abc', content: '<p>a</p>' }))
    await drafts.stash(key)
    await drafts.restore(key)
    drafts.take('entries/abc') // the entry mounted before the lock screen navigated
    expect(drafts.takeLandingRoute()).toEqual({ path: '/', hash: '#E-abc' })
    expect(drafts.takeLandingRoute()).toBe('/')
  })

  describe('autosave', () => {
    let protection: DraftProtection
    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
      protection = 'plain'
      setDraftProtection(() => protection)
    })
    afterEach(() => {
      vi.useRealTimers()
      setDraftProtection(() => 'locked')
    })
    const a = (content = '<p>typed</p>') => () => ({ entryId: 'entries/a', content })
    const saves = () => vi.mocked(db.saveDrafts).mock.calls.length

    it('waits for a pause in typing, but not forever', async () => {
      const drafts = useDraftsStore()
      register('entries/a', a())
      const before = saves()
      drafts.touch()
      await vi.advanceTimersByTimeAsync(900)
      expect(saves()).toBe(before)
      await vi.advanceTimersByTimeAsync(200)
      expect(saves()).toBe(before + 1)

      for (let i = 0; i < 11; i++) {
        drafts.touch()
        await vi.advanceTimersByTimeAsync(500)
      }
      expect(saves()).toBe(before + 2)
    })

    it('brings drafts back without a PIN', async () => {
      register('entries/a', a())
      await useDraftsStore().autosave()
      setActivePinia(createPinia()) // the app starts again
      const drafts = useDraftsStore()
      await drafts.restore(null)
      expect(drafts.restored['entries/a'].content).toBe('<p>typed</p>')
      expect(drafts.landingEntryId).toBe('entries/a')
    })

    it('encrypts drafts with the PIN key', async () => {
      protection = await pinKey()
      register('entries/a', a('<p>secret words</p>'))
      await useDraftsStore().autosave()
      expect(fake.payload).toBeTruthy()
      expect(fake.payload).not.toContain('secret words')
      expect(atob(fake.payload!)).not.toContain('secret words')
    })

    it('stores nothing when it could not be protected', async () => {
      register('entries/a', a())
      await useDraftsStore().autosave()
      expect(fake.payload).toBeTruthy()
      protection = 'none' // e.g. encryption was turned on without a PIN
      await useDraftsStore().autosave()
      expect(fake.payload).toBeNull()
    })

    it('removes a draft once its editor closes, but not because of a lock', async () => {
      const drafts = useDraftsStore()
      const key = await pinKey()
      protection = key
      const unregister = register('entries/a', a())
      const done = drafts.stash(key)
      protection = 'locked'
      unregister() // the lock unmounts the editor
      await done
      await drafts.autosave()
      expect(fake.payload).toBeTruthy()

      await drafts.restore(key)
      protection = key
      drafts.take('entries/a')
      const saved = register('entries/a', a())
      saved()
      await drafts.autosave()
      expect(fake.payload).toBeNull()
    })
  })
})
