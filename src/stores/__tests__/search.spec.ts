/** Search over the real (in-memory) PouchDB, mostly with encryption on. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import db from '@/services/db'
import { settle } from './settle'
import { useLockStore } from '../lock'
import { useEntriesStore } from '../entries'
import { usePagesStore } from '../pages'
import { useSearchStore } from '../search'
import type { Page } from '@/types/page'

vi.mock('@/router', () => ({ default: { push: vi.fn() } }))
vi.mock('@/services/passkeys', () => ({
  isPasskeySupported: vi.fn().mockResolvedValue(false),
  registerPasskey: vi.fn(),
  unlockPinWithPasskey: vi.fn(),
}))

const PASSPHRASE = 'correct horse battery staple'

describe('search store', () => {
  let lock: ReturnType<typeof useLockStore>
  let entries: ReturnType<typeof useEntriesStore>
  let search: ReturnType<typeof useSearchStore>
  let harbour: string

  function find(query: string): string[] {
    search.query = query
    return search.getResults(50).map((r) => r.title.map((s) => s.text).join(''))
  }

  beforeEach(async () => {
    await db.reset()
    setActivePinia(createPinia())
    lock = useLockStore()
    entries = useEntriesStore()
    await lock.load()
    await lock.setPin('1234')
    await lock.unlock('1234')
    await lock.enableEncryption(PASSPHRASE)
    search = useSearchStore()

    harbour = (
      await entries.addEntry({
        title: 'Harbour',
        content: '<p>Der große Leuchtturm</p><p>am Meer</p>',
        tags: ['Urlaub'],
        favorite: true,
        location: { latitude: 1, longitude: 2, address: 'Hauptplatz, Graz' },
        timestamp: 3000,
      })
    )._id
    await entries.addEntry({ title: 'Office', content: '<p>Meeting</p>', timestamp: 2000 })
    await entries.addEntry({
      title: 'Private',
      content: '<p>Geheimer Leuchtturm</p>',
      restricted: true,
      timestamp: 4000,
    })
  }, 90000)

  afterEach(async () => {
    await settle(entries)
  }, 30000)

  it('finds entries without a tag, apart from the search panel', async () => {
    await search.refresh()
    search.query = 'office'
    const titles = (text: string, tag: string) =>
      search.findWithoutTag(text, tag, 50).results.map((r) => r.title.map((p) => p.text).join(''))

    expect(titles('leuchtturm', 'Reise')).toEqual(['Harbour'])
    expect(titles('leuchtturm', 'Urlaub')).toEqual([])
    lock.setEntriesUnlocked(true)
    expect(titles('leuchtturm', 'Reise')).toEqual(['Private', 'Harbour'])
    expect(search.findWithoutTag('leuchtturm', 'Reise', 1)).toMatchObject({ count: 2 })
    expect(titles('  ', 'Reise')).toEqual([])
    const tagged = (text: string, tag: string, tags: string[]) =>
      search.findWithoutTag(text, tag, 50, tags).results.map((r) => r.id)
    expect(tagged('', 'Reise', ['Urlaub'])).toEqual([harbour])
    expect(tagged('meer', 'Reise', ['Urlaub'])).toEqual([harbour])
    expect(tagged('office', 'Reise', ['Urlaub'])).toEqual([])
    expect(tagged('', 'Reise', ['Urlaub', 'Arbeit'])).toEqual([])
    expect(tagged('', 'Urlaub', ['Urlaub'])).toEqual([])
    expect(search.query).toBe('office')
  })

  it('finds encrypted entries by text, tag and place, and applies the filters', async () => {
    const stored = JSON.stringify(await db.getEntry(harbour))
    expect(stored).not.toContain('Leuchtturm')

    await search.refresh()
    expect(search.progress).toBeNull()
    expect(find('GROSSE leuchtturm')).toEqual(['Harbour'])
    expect(find('"Leuchtturm am"')).toEqual(['Harbour'])
    expect(find('urlaub graz')).toEqual(['Harbour'])
    expect(search.getResults(50)[0].snippet.map((s) => s.text).join('')).toBe(
      '#Urlaub · Hauptplatz, Graz',
    )
    expect(find('leuchtturm office')).toEqual([])
    expect(find('me')).toEqual(['Harbour', 'Office'])

    entries.favoritesOnly = true
    expect(find('me')).toEqual(['Harbour'])
    entries.filterTags = ['other']
    expect(find('me')).toEqual([])
  })

  it('finds entries by the title of a recording', async () => {
    const memo = new File([new Uint8Array([1])], 'memo.mp3', { type: 'audio/mpeg' })
    await entries.uploadEntryAudio(harbour, memo)
    await entries.setAttachmentTitle(harbour, 'memo.mp3', 'Möwen am Morgen')
    await search.refresh()
    expect(find('mowen')).toEqual(['Harbour'])
    const [result] = search.getResults(1)
    expect(result.snippet.map((s) => s.text).join('')).toContain('Möwen am Morgen')
  }, 30000)

  it('searches restricted entries by title only until they are unlocked', async () => {
    await search.refresh()
    expect(search.hasHiddenEntries).toBe(true)
    expect(find('geheimer')).toEqual([])
    expect(find('private')).toEqual(['Private'])
    expect(search.getResults(50)[0]).toMatchObject({ locked: true, snippet: [] })

    lock.setEntriesUnlocked(true)
    expect(search.hasHiddenEntries).toBe(false)
    expect(find('leuchtturm')).toEqual(['Private', 'Harbour'])
  })

  it('limits the timeline to the matches until the filter is cleared', async () => {
    await search.refresh()
    find('me')
    await search.showInTimeline()
    const shown = () => entries.entries.map((e) => e.title)
    expect(shown()).toEqual(['Harbour', 'Office'])
    expect(entries.isFiltered).toBe(true)
    expect(entries.hasMore).toBe(false)

    // Combines with the other filters, also when they change afterwards
    entries.toggleFavoritesOnly()
    await vi.waitFor(() => expect(shown()).toEqual(['Harbour']))
    entries.toggleFavoritesOnly()
    await vi.waitFor(() => expect(shown()).toEqual(['Harbour', 'Office']))

    // An entry stays while it is read, even if an edit removes the word
    await entries.updateEntry(harbour, { content: '<p>Berg</p>' })
    expect(entries.entryIndex.map((e) => e.id)).toContain(harbour)

    await entries.setTextFilter(null)
    expect(shown()).toEqual(['Private', 'Harbour', 'Office'])

    await search.showInTimeline()
    lock.lock()
    expect(entries.textFilter).toBeNull()
  }, 30000)

  it('lists entries with little or no text until they are marked as fine', async () => {
    const add = (title: string, extra = {}) => entries.addEntry({ title, content: '', ...extra })
    const long = `<p>${'Wort '.repeat(11)}</p>`
    await add('Born', { milestone: true, timestamp: 5000 })
    await add('Long', { content: long, timestamp: 6000 })
    const photo = await add('Photo', { timestamp: 7000 })
    await db.putAttachment(photo._id, 'a.jpg', 'image/jpeg', new Blob(['x']))
    await search.refresh()

    expect(find('')).toEqual([])
    search.shortFilter = 'open'
    // Milestones, longer entries and the locked "Private" are left out
    expect(find('')).toEqual(['Photo', 'Harbour', 'Office'])
    expect(search.getResults(1)[0]).toMatchObject({ words: 0, hasPicture: true, hasAudio: false })
    expect(find('meeting')).toEqual(['Office'])
    find('')

    await search.setShortOk(photo._id, true)
    expect(find('')).toEqual(['Harbour', 'Office'])
    expect(search.keptCount).toBe(1)
    // Also after reading it again, and after an edit
    await entries.updateEntry(photo._id, { title: 'Picture' })
    await search.refresh()
    expect(find('')).toEqual(['Harbour', 'Office'])
    search.shortFilter = 'kept'
    expect(find('')).toEqual(['Picture'])
    expect(search.getResults(1)[0].hasPicture).toBe(true)

    await search.setShortOk(photo._id, false)
    search.shortFilter = 'open'
    expect(find('')).toEqual(['Picture', 'Harbour', 'Office'])

    await search.showInTimeline()
    expect(entries.entries.map((e) => e.title)).toEqual(['Picture', 'Harbour', 'Office'])
    expect(entries.textFilter?.short).toBe(true)

    lock.lock()
    expect(search.shortFilter).toBeNull()
  }, 30000)

  it('picks up edits, new and deleted entries, reading only what changed', async () => {
    await search.refresh()
    const read = vi.spyOn(db, 'getEntriesByIds')
    await entries.updateEntry(harbour, { content: '<p>Fischmarkt</p>' })
    await search.refresh()
    expect(read).toHaveBeenCalledTimes(1)
    expect(read).toHaveBeenCalledWith([harbour])
    read.mockRestore()
    expect(find('fischmarkt')).toEqual(['Harbour'])
    expect(find('leuchtturm')).toEqual([])

    await entries.deleteEntry(harbour)
    await search.refresh()
    expect(find('fischmarkt')).toEqual([])
  })

  it('forgets everything when the diary locks, also while it is reading', async () => {
    await search.refresh()
    expect(find('office')).toEqual(['Office'])
    lock.lock()
    expect(search.query).toBe('')
    expect(find('office')).toEqual([])

    await lock.unlock('1234')
    const reading = search.refresh()
    lock.lock()
    await reading
    expect(find('office')).toEqual([])
    expect(search.progress).toBeNull()
  }, 30000)

  it('reports entries it cannot decrypt and finds them once the keys are there', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    lock.keyring = null
    await search.refresh()
    expect(search.unreadableCount).toBe(3)
    expect(find('office')).toEqual([])

    expect(await lock.unlockEncryption(PASSPHRASE)).toBe(true)
    await search.refresh()
    expect(search.unreadableCount).toBe(0)
    expect(find('office')).toEqual(['Office'])
    error.mockRestore()
  }, 30000)

  it('finds nothing by the tag of a locked collection until it is unlocked', async () => {
    await search.refresh()
    usePagesStore().pages = [
      { _id: 'pages/1', kind: 'other', title: 'Urlaub', tag: 'Urlaub', restricted: true } as Page,
    ]
    expect(find('urlaub')).toEqual([])
    lock.setEntriesUnlocked(true)
    expect(find('urlaub')).toEqual(['Harbour'])
  })
})
