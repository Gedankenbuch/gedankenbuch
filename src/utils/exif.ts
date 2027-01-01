import ExifReader from 'exifreader'
import { clockMoment, type FixedMoment } from './entryTime'
import { useConfigStore } from '@/stores/config'
import type { EntryLocation } from '../types'

/** Minutes for an offset such as "+02:00", as newer cameras and phones store it. */
function parseOffset(text: string | undefined): number | undefined {
  const match = /^([+-])(\d{2}):(\d{2})/.exec(text ?? '')
  if (!match) return undefined
  const minutes = Number(match[2]) * 60 + Number(match[3])
  return minutes > 14 * 60 ? undefined : match[1] === '-' ? -minutes : minutes
}

/** When a photo was taken, on the clock of the camera. */
export async function extractExifDate(file: File): Promise<FixedMoment | null> {
  try {
    const tags = await ExifReader.load(file)
    const tag = tags['DateTimeOriginal'] || tags['DateTime'] || tags['CreateDate']
    const value = tag?.description
    if (!value) return null
    // Each time has an offset of its own
    const offset = tags['DateTimeOriginal'] ? tags['OffsetTimeOriginal'] : tags['OffsetTime']
    const iso = value
      .replace(/^([0-9]{4}):([0-9]{2}):([0-9]{2})/, '$1-$2-$3')
      .replace(' ', 'T')
    return clockMoment(iso, parseOffset(offset?.description))
  } catch (err) {
    console.error('Failed to extract EXIF date', err)
    return null
  }
}

function parseCoordinate(raw: unknown): number[] | null {
  if (Array.isArray(raw)) {
    // ExifReader may return either numbers or [numerator, denominator] pairs
    return (raw as Array<number | [number, number]>).map((v) =>
      Array.isArray(v) ? (v[1] ? v[0] / v[1] : v[0]) : v,
    )
  }
  if (typeof raw === 'number') return [raw]
  if (typeof raw === 'string') {
    const parts = raw.match(/[\d.]+/g)
    return parts ? parts.map((p) => parseFloat(p)) : null
  }
  return null
}

function toDecimal(coords: number[], ref: string): number {
  const [deg, min = 0, sec = 0] = coords
  const sign = ref === 'S' || ref === 'W' ? -1 : 1
  return sign * (deg + min / 60 + sec / 3600)
}

export async function extractExifLocation(
  file: File,
): Promise<Pick<EntryLocation, 'latitude' | 'longitude'> | null> {
  try {
    const tags = await ExifReader.load(file)
    const latRef =
      (tags['GPSLatitudeRef']?.description as string | undefined) ||
      (tags['GPSLatitudeRef']?.value as string[] | undefined)?.[0]
    const lonRef =
      (tags['GPSLongitudeRef']?.description as string | undefined) ||
      (tags['GPSLongitudeRef']?.value as string[] | undefined)?.[0]
    const latCoords = parseCoordinate(
      tags['GPSLatitude']?.value ?? tags['GPSLatitude']?.description,
    )
    const lonCoords = parseCoordinate(
      tags['GPSLongitude']?.value ?? tags['GPSLongitude']?.description,
    )
    if (!latCoords || !latRef || !lonCoords || !lonRef) return null
    const latitude = toDecimal(latCoords, latRef)
    const longitude = toDecimal(lonCoords, lonRef)
    if (isNaN(latitude) || isNaN(longitude)) return null
    return { latitude, longitude }
  } catch (err) {
    console.error('Failed to extract EXIF location', err)
    return null
  }
}

/** The name of a place, or its coordinates if the user doesn't want names looked up. */
export async function reverseGeocode(
  latitude: number,
  longitude: number,
): Promise<{ address: string; name?: string }> {
  if (!useConfigStore().placeNames) {
    return { address: `${latitude.toFixed(6)}, ${longitude.toFixed(6)}` }
  }
  const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${latitude}&lon=${longitude}`
  const res = await fetch(url)
  const data = await res.json()
  return {
    address: data.display_name || `${latitude}, ${longitude}`,
    name: data.name,
  }
}
