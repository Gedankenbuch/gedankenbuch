/** On which day entries of other time zones count, against the real (in-memory) PouchDB. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import db from '@/services/db'
import { deviceOffset, homeTimeZone } from '@/utils/entryTime'
import { useConfigStore } from '../config'
import { useEntriesStore } from '../entries'
import { settle } from './settle'

vi.mock('@/router', () => ({ default: { push: vi.fn() } }))

describe('days of entries', () => {
  let entries: ReturnType<typeof useEntriesStore>
  const old = (key: string, iso: string, fields: object = {}) =>
    db.addEntry({
      _id: `entries/${key}`,
      date: iso,
      timestamp: Date.parse(iso),
      title: key,
      content: '',
      wordCount: 1,
      ...fields,
    } as never)

  beforeEach(async () => {
    await db.reset()
    homeTimeZone.value = 'Europe/Berlin'
    setActivePinia(createPinia())
    entries = useEntriesStore()
    await old('lisbon', '2026-05-10T22:30:00Z', { utcOffset: 60 })
    await old('home', '2026-05-10T22:30:00Z')
    await old('journey', '2026-05-10T22:30:00Z', { timezone: 'America/New_York', tags: ['x'] })
    await entries.loadEntries()
    await entries.ensureEntryIndexFullyLoaded()
  })
  afterEach(async () => {
    await settle(entries)
    vi.useRealTimers()
    homeTimeZone.value = ''
  })

  it('puts each on the day of the place it was written in', async () => {
    const days = Object.entries(entries.entriesByDate).map(([day, es]) => [day, es.map((e) => e.title)])
    expect(days).toEqual([
      ['2026-05-11', ['home']],
      ['2026-05-10', ['lisbon', 'journey']],
    ])
    // The calendar and the life view read the index
    expect(entries.entryIndex.map((e) => new Date(e.timestamp).getDate())).toEqual([11, 10, 10])
    // All were written at the same time
    expect(new Set(entries.entryIndex.map((e) => e.moment)).size).toBe(1)
    const heads = await db.listEntryHeads()
    expect(heads.map((h) => new Date(h.timestamp).getDate())).toEqual([10, 10, 11])
    expect(await db.getAllDates()).toEqual(['2026-05-11', '2026-05-10'])
  })

  it('looks for a period by the days of the entries', async () => {
    const found = await db.getEntriesBetweenTimestamps(
      new Date(2026, 4, 10).getTime(),
      new Date(2026, 4, 11).getTime() - 1,
    )
    expect(found.map((e) => e.title)).toEqual(['lisbon', 'journey'])
  })

  it('stores the clock of this device with a new entry, and with a new time', async () => {
    const timestamp = Date.parse('2026-01-05T12:00:00Z')
    const entry = await entries.addEntry({ title: 'new', timestamp })
    expect((await db.getEntry(entry._id)).utcOffset).toBe(deviceOffset(timestamp))
    const summer = Date.parse('2026-07-05T12:00:00Z')
    await entries.updateEntry(entry._id, { timestamp: summer })
    expect((await db.getEntry(entry._id)).utcOffset).toBe(deviceOffset(summer))
  })

  it('moves days when the home time zone changes', async () => {
    homeTimeZone.value = 'America/New_York'
    await entries.refreshDays()
    expect(Object.keys(entries.entriesByDate)).toEqual(['2026-05-10'])
    expect(entries.entryIndex.map((e) => new Date(e.timestamp).getDate())).toEqual([10, 10, 10])
  })

  it('looks up "on this day" again when the day changed', async () => {
    await old('a', '2020-03-13T12:00:00Z')
    await old('b', '2020-03-14T12:00:00Z')
    entries.resetIndexState()
    await entries.loadEntries()
    await entries.ensureEntryIndexFullyLoaded()
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 2, 13, 12) })
    expect((await entries.getOnThisDayEntries()).map((e) => e.title)).toEqual(['a'])
    vi.setSystemTime(new Date(2026, 2, 14, 9))
    expect((await entries.getOnThisDayEntries()).map((e) => e.title)).toEqual(['b'])
  })

  it('makes the zone of this device the home of a diary with entries, once', async () => {
    homeTimeZone.value = ''
    const config = useConfigStore()
    // The app loads the settings twice at the start
    await Promise.all([config.loadHomeTimeZone(), config.loadHomeTimeZone()])
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone
    expect([homeTimeZone.value, await db.getHomeTimeZone()]).toEqual([zone, zone])
    await config.saveHomeTimeZone('Asia/Tokyo')
    homeTimeZone.value = ''
    await config.loadHomeTimeZone()
    expect(homeTimeZone.value).toBe('Asia/Tokyo')
  })

  it('leaves the home of an empty diary open, which may still sync', async () => {
    await settle(entries)
    await db.reset()
    homeTimeZone.value = ''
    await useConfigStore().loadHomeTimeZone()
    expect(await db.getHomeTimeZone()).toBeNull()
  })
})
