import { readFileSync } from 'node:fs'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { addDemoDiary, type DemoDiary } from '../demoDiary'

const { byTag, addEntry, uploadEntryImage, create, setCover } = vi.hoisted(() => ({
  byTag: new Map<string, { _id: string }>(),
  addEntry: vi.fn(),
  uploadEntryImage: vi.fn(),
  create: vi.fn(),
  setCover: vi.fn(),
}))
vi.mock('@/services/db', () => ({ default: { getEntry: async () => ({}) } }))
vi.mock('@/stores/entries', () => ({ useEntriesStore: () => ({ addEntry, uploadEntryImage }) }))
vi.mock('@/stores/pages', () => ({
  usePagesStore: () => ({ ensureLoaded: async () => {}, byTag, create, setCover }),
}))

const read = (path: string) => readFileSync(`public${path}`)
const now = new Date(2027, 0, 4, 12)

describe('addDemoDiary', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    byTag.clear()
    addEntry.mockImplementation(async ({ title }) => ({ _id: `entries/${title}` }))
    create.mockImplementation(async ({ title }) => ({ _id: `pages/${title}` }))
    setCover.mockResolvedValue({ _rev: '2-cover' })
    vi.stubGlobal(
      'fetch',
      vi.fn(async (path: string) => new Response(new Uint8Array(read(path)))),
    )
  })

  it('adds the entries of the last days with their photos', async () => {
    await addDemoDiary('en', now)

    expect(addEntry).toHaveBeenCalledTimes(10)
    expect(uploadEntryImage).toHaveBeenCalledTimes(5)
    const fjord = addEntry.mock.calls.map(([entry]) => entry).find((e) => e.location)
    expect(fjord.title).toBe('Above the fjord')
    expect(new Date(fjord.timestamp)).toEqual(new Date(2027, 0, 3, 16, 40))
    expect(uploadEntryImage.mock.calls[0][0]).toBe('entries/Above the fjord')
    expect(uploadEntryImage.mock.calls[0][1].name).toBe('fjord.jpg')
  })

  it('has an entry for “On this day”, and a milestone in an earlier year', async () => {
    await addDemoDiary('en', now)
    const entries = addEntry.mock.calls.map(([entry]) => entry)
    const dates = entries.map((entry) => new Date(entry.timestamp))
    expect(dates).toContainEqual(new Date(2026, 0, 4, 8, 15))
    expect(new Date(entries.find((entry) => entry.milestone).timestamp).getFullYear()).toBe(2017)
  })

  it('names the tag of the journey after the month it began in', async () => {
    await addDemoDiary('de', now)

    const journey = create.mock.calls.map(([page]) => page).find((p) => p.kind === 'journey')
    expect(journey.tag).toBe('Norwegen 2026-12')
    expect(journey.partOf).toEqual(['pages/Wandern'])
    const fjord = addEntry.mock.calls.map(([entry]) => entry).find((e) => e.location)
    expect(fjord.tags).toEqual(['Norwegen 2026-12', 'Jonas Weber', 'Wandern'])
  })

  it('uses a collection again that is left from a failed attempt', async () => {
    byTag.set('Hiking', { _id: 'pages/left' })
    await addDemoDiary('en', now)
    const created = create.mock.calls.map(([page]) => page)
    expect(created.map((page) => page.title)).not.toContain('Hiking')
    expect(created.find((page) => page.kind === 'journey').partOf).toEqual(['pages/left'])
  })

  it('writes nothing if a photo cannot be loaded', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (path: string) =>
        path.endsWith('coffee.jpg')
          ? new Response(null, { status: 404 })
          : new Response(new Uint8Array(read(path))),
      ),
    )
    await expect(addDemoDiary('en', now)).rejects.toThrow('coffee.jpg')
    expect(create).not.toHaveBeenCalled()
    expect(addEntry).not.toHaveBeenCalled()
  })

  it('has the same entries in both languages', () => {
    const diaries: Record<string, DemoDiary> = JSON.parse(read('/demo/diary.json').toString())
    const shape = ({ collections, entries }: DemoDiary) => [
      collections.map(({ key, kind, photo }) => [key, kind, photo]),
      entries.map(({ daysAgo, yearsAgo, time, photo, collections, milestone }) => [
        [daysAgo, yearsAgo, time],
        [photo, collections, milestone],
      ]),
    ]
    expect(shape(diaries.de)).toEqual(shape(diaries.en))
  })
})
