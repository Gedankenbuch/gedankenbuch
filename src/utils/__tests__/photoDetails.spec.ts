import { beforeEach, describe, expect, it, vi } from 'vitest'
import { offerPhotoDetails } from '../photoDetails'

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
vi.mock('../exif', () => ({
  reverseGeocode: vi.fn(async () => ({ address: 'Hill 1, Town', name: 'Hill' })),
}))

const time = { timestamp: Date.UTC(2026, 4, 1, 7, 30), utcOffset: 540 }
const place = { latitude: 47.5, longitude: 11.5 }

describe('offerPhotoDetails', () => {
  beforeEach(() => void open.mockReset().mockResolvedValue(true))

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
    expect(open.mock.calls[0]![0].message).toContain('entry.takenAt')
  })

  it('changes nothing when declined, and does not ask without details', async () => {
    open.mockResolvedValue(false)
    expect(await offerPhotoDetails(time, place)).toBeNull()
    expect(await offerPhotoDetails(null, null)).toBeNull()
    expect(open).toHaveBeenCalledTimes(1)
  })
})
