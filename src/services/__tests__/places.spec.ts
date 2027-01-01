import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const json = (body: unknown, ok = true) => ({ ok, status: ok ? 200 : 429, json: async () => body })

/** A fresh module each time, as it remembers answers and the last lookup */
const load = () => import('../places')

describe('places', () => {
  let services: unknown
  const lookups: { url: string; at: number }[] = []

  beforeEach(() => {
    vi.resetModules()
    vi.useFakeTimers()
    services = { placeNames: 'https://places.example' }
    lookups.length = 0
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url === '/services.json') {
          if (services instanceof Error) throw services
          return json(services)
        }
        lookups.push({ url, at: performance.now() })
        return json({ display_name: 'Hill 1, Town', name: 'Hill' })
      }),
    )
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('asks the service that the file names', async () => {
    const { reverseGeocode } = await load()
    expect(await reverseGeocode(1, 2)).toEqual({ address: 'Hill 1, Town', name: 'Hill' })
    expect(lookups[0]!.url).toMatch(/^https:\/\/places\.example\/reverse/)
  })

  it('sends nothing while the service is switched off', async () => {
    services = { placeNames: '' }
    const { searchPlaces } = await load()
    await expect(searchPlaces('Town')).rejects.toThrow()
    expect(lookups).toHaveLength(0)
  })

  it('uses OpenStreetMap when the file is missing', async () => {
    services = new Error('404')
    const { reverseGeocode } = await load()
    await reverseGeocode(1, 2)
    expect(lookups[0]!.url).toContain('https://nominatim.openstreetmap.org/')
  })

  it('leaves a second between lookups and sends the same one once', async () => {
    const { reverseGeocode } = await load()
    const all = Promise.all([reverseGeocode(1, 2), reverseGeocode(3, 4), reverseGeocode(1, 2)])
    await vi.runAllTimersAsync()
    await all
    expect(lookups).toHaveLength(2)
    expect(lookups[1]!.at - lookups[0]!.at).toBeGreaterThanOrEqual(1000)
  })
})
