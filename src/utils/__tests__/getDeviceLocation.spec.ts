/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect, vi, beforeEach, afterAll } from 'vitest'
import { getDeviceLocation, DeviceLocationError } from '../getDeviceLocation'

const reverseGeocodeMock = vi.fn()
vi.mock('../../services/places', () => ({
  reverseGeocode: (...args: unknown[]) => reverseGeocodeMock(...args),
}))

describe('getDeviceLocation', () => {
  const originalGeolocation = navigator.geolocation as Geolocation | undefined

  beforeEach(() => {
    reverseGeocodeMock.mockReset()
    reverseGeocodeMock.mockResolvedValue({ address: 'addr', name: 'name' })
    ;(navigator as any).geolocation = undefined
  })

  it('rejects as unsupported when geolocation is missing', async () => {
    await expect(getDeviceLocation()).rejects.toMatchObject({ reason: 'unsupported' })
  })

  it('resolves the position with the geocoded address, without asking first', async () => {
    ;(navigator as any).geolocation = {
      getCurrentPosition: (cb: PositionCallback) =>
        cb({ coords: { latitude: 1, longitude: 2 } } as GeolocationPosition),
    }
    const result = await getDeviceLocation()
    expect(result).toEqual({ latitude: 1, longitude: 2, address: 'addr', name: 'name' })
  })

  it('falls back to coordinates when reverse geocoding fails', async () => {
    reverseGeocodeMock.mockRejectedValue(new Error('offline'))
    vi.spyOn(console, 'error').mockImplementation(() => {})
    ;(navigator as any).geolocation = {
      getCurrentPosition: (cb: PositionCallback) =>
        cb({ coords: { latitude: 1.5, longitude: 2.25 } } as GeolocationPosition),
    }
    const result = await getDeviceLocation()
    expect(result).toEqual({ latitude: 1.5, longitude: 2.25, address: '1.500000, 2.250000' })
  })

  it('rejects as denied when permission is refused', async () => {
    ;(navigator as any).geolocation = {
      getCurrentPosition: (_cb: PositionCallback, err: PositionErrorCallback) =>
        err({ code: 1, message: 'nope' } as GeolocationPositionError),
    }
    const error = await getDeviceLocation().catch((e) => e)
    expect(error).toBeInstanceOf(DeviceLocationError)
    expect(error.reason).toBe('denied')
  })

  afterAll(() => {
    ;(navigator as any).geolocation = originalGeolocation
  })
})
