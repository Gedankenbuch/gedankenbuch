import { describe, it, expect, vi, beforeEach } from 'vitest'
import { extractExifDate, extractExifLocation } from '../exif'

const { exifLoad } = vi.hoisted(() => ({ exifLoad: vi.fn() }))
vi.mock('exifreader', () => ({
  default: { load: exifLoad },
}))

describe('extractExifLocation', () => {
  beforeEach(() => {
    exifLoad.mockReset()
  })

  it('converts GPS coordinate arrays to decimals', async () => {
    exifLoad.mockResolvedValueOnce({
      GPSLatitude: { value: [[51, 1], [30, 1], [0, 1]] },
      GPSLatitudeRef: { value: ['N'] },
      GPSLongitude: { value: [[0, 1], [7, 1], [0, 1]] },
      GPSLongitudeRef: { value: ['W'] },
    })
    const file = new File([''], 'test.jpg')
    const loc = await extractExifLocation(file)
    expect(loc?.latitude).toBeCloseTo(51.5)
    expect(loc?.longitude).toBeCloseTo(-0.1167)
  })

  it('handles decimal GPS coordinates', async () => {
    exifLoad.mockResolvedValueOnce({
      GPSLatitude: { description: 51.5 },
      GPSLatitudeRef: { description: 'N' },
      GPSLongitude: { description: 0.1167 },
      GPSLongitudeRef: { description: 'W' },
    })
    const file = new File([''], 'decimal.jpg')
    const loc = await extractExifLocation(file)
    expect(loc?.latitude).toBeCloseTo(51.5)
    expect(loc?.longitude).toBeCloseTo(-0.1167)
  })
})

describe('extractExifDate', () => {
  const taken = { DateTimeOriginal: { description: '2026:07:10 21:15:00' } }
  const read = async (tags: object) => {
    exifLoad.mockReset().mockResolvedValueOnce(tags)
    return extractExifDate(new File([''], 'a.jpg'))
  }

  it('uses the time zone the camera stored', async () => {
    expect(await read({ ...taken, OffsetTimeOriginal: { description: '-04:00' } })).toEqual({
      timestamp: Date.parse('2026-07-11T01:15:00Z'),
      utcOffset: -240,
    })
  })

  it.each([undefined, { description: '   :  ' }])('keeps the time without one: %s', async (offset) => {
    const local = new Date(2026, 6, 10, 21, 15)
    expect(await read({ ...taken, ...(offset && { OffsetTimeOriginal: offset }) })).toEqual({
      timestamp: local.getTime(),
      utcOffset: 0 - local.getTimezoneOffset(),
    })
  })
})
