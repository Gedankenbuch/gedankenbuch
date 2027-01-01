import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  getNewestPhotos,
  getPhotoFile,
  getPhotosOfDay,
  normalizeImmichUrl,
  photoMoment,
  testImmich,
} from '../immich'

const auth = { url: 'https://immich.example', apiKey: 'key' }
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })
const version = { major: 4, minor: 0, patch: 1 }
const item = (id: string, localDateTime = '2026-05-01T10:00:00.000Z') => ({
  id,
  originalFileName: `${id}.HEIC`,
  localDateTime,
})
const found = { assets: { items: [item('a')], nextCursor: null } }

/** Answers by path; an Error stands for a request the browser blocked. */
function stubServer(answers: {
  version?: Response | Error
  opaque?: Response | Error
  search?: Response | Error
  thumbnail?: Response | Error
}) {
  const fetchMock = vi.fn(async (url: string, init: RequestInit = {}) => {
    const answer = url.endsWith('/server/version')
      ? init.mode === 'no-cors'
        ? answers.opaque
        : (answers.version ?? json(version))
      : url.endsWith('/search/metadata')
        ? (answers.search ?? json(found))
        : (answers.thumbnail ?? new Response('jpg'))
    if (!answer || answer instanceof Error) throw answer ?? new TypeError('Failed to fetch')
    return answer
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

const blocked = new TypeError('Failed to fetch')

afterEach(() => vi.unstubAllGlobals())

describe('normalizeImmichUrl', () => {
  it.each([
    ['immich.example', 'https://immich.example'],
    [' https://immich.example/ ', 'https://immich.example'],
    ['https://immich.example/api/', 'https://immich.example'],
    ['https://home.example/immich/api', 'https://home.example/immich'],
    ['http://localhost:2283', 'http://localhost:2283'],
  ])('reads %s', (input, expected) => {
    expect(normalizeImmichUrl(input)).toBe(expected)
  })

  it('refuses addresses the browser could not use', () => {
    expect(() => normalizeImmichUrl('http://immich.example')).toThrow(/needsHttps/)
    expect(() => normalizeImmichUrl('ftp://immich.example')).toThrow(/badUrl/)
    expect(() => normalizeImmichUrl('https://')).toThrow(/badUrl/)
  })
})

describe('testImmich', () => {
  it('returns the version and thumbnails', async () => {
    const fetchMock = stubServer({})
    const result = await testImmich(auth)
    expect(result.version).toBe('4.0.1')
    expect(result.thumbnails.map((x) => x.photo.fileName)).toEqual(['a.HEIC'])
    // The key goes only where it is needed, and never into an address
    const [versionCall, searchCall] = fetchMock.mock.calls
    expect(versionCall![1]!.headers).toBeUndefined()
    expect(searchCall![1]!.headers).toMatchObject({ 'x-api-key': 'key' })
    expect(fetchMock.mock.calls.some(([url]) => url.includes('key'))).toBe(false)
  })

  it.each([
    ['unreachable', { version: blocked }],
    ['corsBlocked', { version: blocked, opaque: new Response('') }],
    ['notImmich', { version: new Response('<html>') }],
    ['serverError', { version: new Response('', { status: 502 }) }],
    ['keyHeaderBlocked', { search: blocked }],
    ['badKey', { search: json({}, 401) }],
    ['noReadPermission', { search: json({}, 403) }],
    ['noViewPermission', { thumbnail: json({}, 403) }],
  ])('tells %s apart', async (problem, answers) => {
    stubServer(answers)
    await expect(testImmich(auth)).rejects.toMatchObject({ problem })
  })

  it('asks for the newest pictures of the timeline only', async () => {
    const fetchMock = stubServer({})
    await getNewestPhotos(auth, 4)
    expect(JSON.parse(fetchMock.mock.calls[0]![1]!.body as string)).toEqual({
      type: 'IMAGE',
      visibility: 'timeline',
      withExif: true,
      order: 'desc',
      size: 4,
    })
  })
})

describe('getPhotosOfDay', () => {
  const pages = (...answers: object[]) => {
    const fetchMock = vi.fn<typeof fetch>()
    for (const assets of answers) fetchMock.mockResolvedValueOnce(json({ assets }))
    vi.stubGlobal('fetch', fetchMock)
    return () => fetchMock.mock.calls.map(([, init]) => JSON.parse(init!.body as string))
  }

  it('keeps what was taken on that day by the clock of the place', async () => {
    const bodies = pages({
      items: [
        item('dayBefore', '2026-04-30T23:59:59.000Z'),
        item('evening', '2026-05-01T23:30:00.000Z'),
        item('morning', '2026-05-01T00:10:00.000Z'),
        item('dayAfter', '2026-05-02T00:00:00.000Z'),
      ],
    })
    const photos = await getPhotosOfDay(auth, '2026-05-01')
    expect(photos.map((p) => p.id)).toEqual(['morning', 'evening'])
    expect(bodies()[0]).toMatchObject({
      type: 'IMAGE',
      takenAfter: '2026-04-30T10:00:00.000Z',
      takenBefore: '2026-05-02T12:00:00.000Z',
    })
  })

  it('tells where a photo was taken, if Immich knows', async () => {
    const at = { latitude: 0, longitude: 11.5 }
    pages({
      items: [
        { ...item('a'), exifInfo: { ...at, city: 'X' } },
        { ...item('b'), exifInfo: { latitude: null, longitude: null } },
      ],
    })
    const photos = await getPhotosOfDay(auth, '2026-05-01')
    expect(photos.map((p) => p.place)).toEqual([at, null])
  })

  it('reads further pages by cursor (Immich 4) and by number (older)', async () => {
    let bodies = pages(
      { items: [item('a')], nextCursor: 'c2', nextPage: '2' },
      { items: [item('b')], nextCursor: null, nextPage: null },
    )
    expect(await getPhotosOfDay(auth, '2026-05-01')).toHaveLength(2)
    expect(bodies()[1]).toMatchObject({ cursor: 'c2' })
    expect(bodies()[1]).not.toHaveProperty('page')

    bodies = pages({ items: [item('a')], nextPage: '2' }, { items: [item('b')], nextPage: null })
    expect(await getPhotosOfDay(auth, '2026-05-01')).toHaveLength(2)
    expect(bodies()[1]).toMatchObject({ page: 2 })
  })
})

it('takes the preview of a photo, named as the JPEG it becomes', async () => {
  const fetchMock = vi.fn(async () => new Response('x', { headers: { 'content-type': 'image/webp' } }))
  vi.stubGlobal('fetch', fetchMock)
  const photo = { id: 'a1', fileName: 'IMG_1.trip.HEIC', takenAt: '', place: null }
  const file = await getPhotoFile(auth, photo)
  expect([file.name, file.type]).toEqual(['IMG_1.trip.jpg', 'image/webp'])
  expect(fetchMock).toHaveBeenCalledWith(
    'https://immich.example/api/assets/a1/thumbnail?size=preview',
    expect.anything(),
  )
})

describe('photoMoment', () => {
  it('knows the clock of the place if Immich knows the time zone', async () => {
    const photo = {
      ...item('a', '2026-07-10T21:15:00.000Z'),
      fileCreatedAt: '2026-07-11T01:15:00.000Z',
    }
    const photos = async (timeZone: string | null) => {
      const items = [{ ...photo, exifInfo: { timeZone } }]
      stubServer({ search: json({ assets: { items, nextCursor: null } }) })
      return getNewestPhotos(auth, 1)
    }
    const [known] = await photos('America/New_York')
    expect(photoMoment(known!)).toEqual({ timestamp: Date.parse(photo.fileCreatedAt), utcOffset: -240 })
    const [unknown] = await photos(null)
    expect(photoMoment(unknown!)?.timestamp).toBe(new Date(2026, 6, 10, 21, 15).getTime())
  })
})
