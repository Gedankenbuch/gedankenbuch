import { beforeEach, describe, expect, it, vi } from 'vitest'
import { newEntryDetails, offerPhotoDetails } from '../photoDetails'

const open = vi.hoisted(() => vi.fn())
vi.mock('@/stores/config', () => ({ useConfigStore: () => ({ timeFormat: 'auto' }) }))
vi.mock('@/stores/dialog', () => ({ useDialogStore: () => ({ open }) }))
vi.mock('@/i18n', () => ({
  default: {
    global: {
      locale: { value: 'en' },
      t: (key: string, params?: object) => `${key} ${JSON.stringify(params ?? {})}`,
    },
  },
}))
const reverseGeocode = vi.hoisted(() => vi.fn())
vi.mock('@/services/places', () => ({ reverseGeocode }))

const time = { timestamp: Date.UTC(2026, 4, 1, 7, 30), utcOffset: 540 }
const place = { latitude: 47.5, longitude: 11.5 }

beforeEach(() => {
  open.mockReset().mockResolvedValue(true)
  reverseGeocode.mockReset().mockResolvedValue({ address: 'Hill 1, Town', name: 'Hill' })
})

describe('offerPhotoDetails', () => {
  it('asks once and returns the time and the named place', async () => {
    expect(await offerPhotoDetails(time, place, 3)).toEqual({
      ...time,
      location: { ...place, address: 'Hill 1, Town', name: 'Hill' },
    })
    expect(open).toHaveBeenCalledTimes(1)
    expect(open.mock.calls[0]![0].message).toContain('entry.imagesUpdatePrompt')
    // As the clock there showed it
    expect(open.mock.calls[0]![0].message).toContain('4:30:00')
  })

  it('leaves out the time when only the place is offered', async () => {
    expect(Object.keys((await offerPhotoDetails(null, place))!)).toEqual(['location'])
    expect(open.mock.calls[0]![0].message).toContain('entry.photoPlacePrompt')
  })

  it('changes nothing when declined, and does not ask without details', async () => {
    open.mockResolvedValue(false)
    expect(await offerPhotoDetails(time, place)).toBeNull()
    expect(await offerPhotoDetails(null, null)).toBeNull()
    expect(open).toHaveBeenCalledTimes(1)
  })

  it('sends the coordinates only after a yes', async () => {
    open.mockImplementation(async ({ message }) => {
      expect(message).toContain('entry.photoPlaceLookup')
      expect(reverseGeocode).not.toHaveBeenCalled()
      return false
    })
    await offerPhotoDetails(time, place)
    expect(open).toHaveBeenCalled()
    expect(reverseGeocode).not.toHaveBeenCalled()
  })
})

describe('newEntryDetails', () => {
  it('takes the time without asking', async () => {
    expect(await newEntryDetails(time, null)).toEqual(time)
    expect(open).not.toHaveBeenCalled()
  })

  it('leaves out the place and sends nothing when declined', async () => {
    open.mockResolvedValue(false)
    expect(await newEntryDetails(time, place)).toEqual(time)
    expect(reverseGeocode).not.toHaveBeenCalled()
  })

  it('names the place after a yes', async () => {
    expect((await newEntryDetails(time, place)).location?.name).toBe('Hill')
  })
})
