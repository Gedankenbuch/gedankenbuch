import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope, reactive, ref, type EffectScope } from 'vue'
import { flushPromises } from '@vue/test-utils'
import { getPhotosOfDay } from '@/services/immich'
import { usePhotoDays } from '../usePhotoDays'

const auth = { url: 'https://immich.example', apiKey: 'key' }
const config = reactive({ immichAuth: auth as typeof auth | null, immichSuggest: true })
const entries = reactive({
  indexFullyLoaded: true,
  entryIndex: [] as { id: string; timestamp: number; utcOffset?: number }[],
})
vi.mock('@/stores/config', () => ({ useConfigStore: () => config }))
vi.mock('@/stores/entries', () => ({ useEntriesStore: () => entries }))
vi.mock('@/services/immich', () => ({ getPhotosOfDay: vi.fn() }))

const visibility = ref('visible')
vi.mock('@vueuse/core', async (original) => ({
  ...(await original<typeof import('@vueuse/core')>()),
  useDocumentVisibility: () => visibility,
}))

const entryOn = (day: number, month = 9) => ({
  id: `${month}-${day}`,
  timestamp: new Date(2026, month, day, 23, 30).getTime(),
})
const photo = (day: string) => ({
  id: day,
  fileName: 'a.jpg',
  takenAt: `${day}T09:00:00`,
  place: null,
})
const asked = () => vi.mocked(getPhotosOfDay).mock.calls.map(([, day]) => day)

describe('usePhotoDays', () => {
  let scope: EffectScope
  let withPhotos: string[]
  const start = (wanted = () => true) => scope.run(() => usePhotoDays(wanted))!

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] })
    vi.setSystemTime(new Date(2026, 9, 8, 20))
    scope = effectScope()
    visibility.value = 'visible'
    Object.assign(config, { immichAuth: auth, immichSuggest: true })
    Object.assign(entries, { indexFullyLoaded: true, entryIndex: [entryOn(7), entryOn(1, 8)] })
    withPhotos = ['2026-10-08', '2026-10-07', '2026-10-05', '2026-10-03', '2026-10-02']
    vi.mocked(getPhotosOfDay)
      .mockReset()
      .mockImplementation(async (_, day) => (withPhotos.includes(day) ? [photo(day)] : []))
  })
  afterEach(() => {
    scope.stop()
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('finds the newest days with photos but no entry, and asks for no more', async () => {
    const days = start()
    await flushPromises()
    expect(days.value.map((d) => d.day)).toEqual(['2026-10-08', '2026-10-05', '2026-10-03'])
    expect(asked()).toEqual(['2026-10-08', '2026-10-06', '2026-10-05', '2026-10-04', '2026-10-03'])
  })

  it('moves on to the next day once one has an entry', async () => {
    const days = start()
    await flushPromises()
    vi.mocked(getPhotosOfDay).mockClear()
    entries.entryIndex = [entryOn(8), ...entries.entryIndex]
    await flushPromises()
    expect(days.value.map((d) => d.day)).toEqual(['2026-10-05', '2026-10-03', '2026-10-02'])
    expect(asked()).toEqual(['2026-10-02'])
  })

  it('counts what happens after midnight to the evening before', async () => {
    entries.entryIndex = [
      // About the 7th, written at 1 a.m.
      { id: 'night', timestamp: new Date(2026, 9, 8, 1).getTime() },
      entryOn(1, 8),
    ]
    vi.mocked(getPhotosOfDay).mockImplementation(async (_, day) =>
      day === '2026-10-06' || day === '2026-10-05'
        ? [
            { ...photo(day), takenAt: `${day}T01:00:00` },
            ...(day === '2026-10-05' ? [photo(day)] : []),
          ]
        : [],
    )
    const days = start()
    await flushPromises()
    expect(asked()).not.toContain('2026-10-07')
    expect(asked()).toContain('2026-10-08')
    expect(days.value).toEqual([{ day: '2026-10-05', photos: [photo('2026-10-05')], count: 2 }])
  })

  it('goes by the clock of the place an entry was written in', async () => {
    // 23:30 on the 5th in Honolulu
    entries.entryIndex = [
      { id: 'far', timestamp: Date.UTC(2026, 9, 6, 9, 30), utcOffset: -600 },
      entryOn(1, 8),
    ]
    start()
    await flushPromises()
    expect(asked()).toContain('2026-10-06')
    expect(asked()).not.toContain('2026-10-05')
  })

  it('waits until the diary is loaded far enough back', async () => {
    Object.assign(entries, { indexFullyLoaded: false, entryIndex: [entryOn(7)] })
    const days = start()
    await flushPromises()
    expect(getPhotosOfDay).not.toHaveBeenCalled()
    entries.entryIndex = [entryOn(7), entryOn(29, 8)]
    await flushPromises()
    expect(days.value).toHaveLength(3)
  })

  it.each([
    ['not connected', { immichAuth: null }],
    ['turned off', { immichSuggest: false }],
  ])('asks nothing when Immich is %s', async (_, change) => {
    Object.assign(config, change)
    start()
    await flushPromises()
    expect(getPhotosOfDay).not.toHaveBeenCalled()
  })

  it('stays quiet when Immich does not answer', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.mocked(getPhotosOfDay).mockRejectedValue(new Error('offline'))
    const days = start()
    await flushPromises()
    expect(days.value).toEqual([])
  })

  it('looks again when the app is opened the next day', async () => {
    const days = start()
    await flushPromises()
    visibility.value = 'hidden'
    await flushPromises()
    vi.setSystemTime(new Date(2026, 9, 9, 8))
    withPhotos.push('2026-10-09', '2026-10-06')
    visibility.value = 'visible'
    await flushPromises()
    expect(days.value.map((d) => d.day)).toEqual(['2026-10-09', '2026-10-08', '2026-10-06'])
  })
})
