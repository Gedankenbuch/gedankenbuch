import type { EntryLocation } from '../types'
import { reverseGeocode } from '../services/places'

export class DeviceLocationError extends Error {
  constructor(
    message: string,
    public readonly reason: 'unsupported' | 'denied' | 'unavailable',
  ) {
    super(message)
    this.name = 'DeviceLocationError'
  }
}

/**
 * Read the device's current position and resolve it to an address.
 *
 * Only call this from an explicit user action (e.g. "Use current location"):
 * the browser may show its own permission prompt. Rejects with a
 * DeviceLocationError when the position can't be read. If reverse geocoding
 * fails the coordinates are used as the address.
 */
export function getDeviceLocation(): Promise<EntryLocation> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    return Promise.reject(new DeviceLocationError('Geolocation is not supported', 'unsupported'))
  }

  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude } = pos.coords
        try {
          const geo = await reverseGeocode(latitude, longitude)
          resolve({ latitude, longitude, address: geo.address, name: geo.name })
        } catch (error) {
          console.error('Reverse geocoding failed:', error)
          resolve({ latitude, longitude, address: `${latitude.toFixed(6)}, ${longitude.toFixed(6)}` })
        }
      },
      (err) => {
        // GeolocationPositionError.PERMISSION_DENIED === 1
        const reason = err.code === 1 ? 'denied' : 'unavailable'
        reject(new DeviceLocationError(err.message, reason))
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 60000,
      },
    )
  })
}
