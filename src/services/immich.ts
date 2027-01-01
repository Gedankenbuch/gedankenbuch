/**
 * Reads pictures from the user's own Immich server (https://immich.app).
 *
 * The browser talks to Immich directly, so the server has to allow requests
 * from this app's address (CORS). If it doesn't, the reverse proxy in front of
 * it can be set up to do so, see docs/en/immich.md.
 */
import { clockMoment } from '@/utils/entryTime'

export interface ImmichAuth {
  /** Address of the server, without a trailing slash or "/api" */
  url: string
  apiKey: string
}

export interface ImmichPhoto {
  id: string
  fileName: string
  /** When it was taken by the clock at that place, without a time zone: "2026-05-01T09:30:00" */
  takenAt: string
  /** Minutes that clock was ahead of UTC, if Immich knows its time zone */
  utcOffset?: number
  place: { latitude: number; longitude: number } | null
}

export type ImmichProblem =
  | 'badUrl'
  | 'needsHttps'
  | 'unreachable'
  | 'corsBlocked'
  | 'keyHeaderBlocked'
  | 'notImmich'
  | 'badKey'
  | 'noReadPermission'
  | 'noViewPermission'
  | 'serverError'

export class ImmichError extends Error {
  constructor(
    readonly problem: ImmichProblem,
    readonly status?: number,
  ) {
    super(`Immich: ${problem}${status ? ` (${status})` : ''}`)
    this.name = 'ImmichError'
  }
}

const TIMEOUT_MS = 15000

/** Accepts what people paste: with or without scheme, "/api" or a trailing slash. */
export function normalizeImmichUrl(input: string): string {
  const text = input.trim()
  let url: URL
  try {
    url = new URL(/^[a-z][a-z\d+.-]*:\/\//i.test(text) ? text : `https://${text}`)
  } catch {
    throw new ImmichError('badUrl')
  }
  if (!['https:', 'http:'].includes(url.protocol)) throw new ImmichError('badUrl')
  const isLocal = ['localhost', '127.0.0.1'].includes(url.hostname)
  if (url.protocol === 'http:' && !isLocal) throw new ImmichError('needsHttps')
  return url.origin + url.pathname.replace(/\/+$/, '').replace(/\/api$/, '')
}

/** Stops a request after a while, or when the caller no longer needs it. */
function withTimeout(signal?: AbortSignal): { signal: AbortSignal } {
  const timeout = AbortSignal.timeout(TIMEOUT_MS)
  return { signal: signal ? AbortSignal.any([signal, timeout]) : timeout }
}

/** Rejects with a TypeError when the browser got no answer it may read. */
function send(url: string, init: RequestInit = {}): Promise<Response> {
  return fetch(url, {
    credentials: 'omit',
    cache: 'no-store',
    ...withTimeout(),
    ...init,
  })
}

async function sendWithKey(
  auth: ImmichAuth,
  path: string,
  missingPermission: ImmichProblem,
  init: RequestInit = {},
): Promise<Response> {
  let res: Response
  try {
    res = await send(`${auth.url}/api${path}`, {
      ...init,
      headers: { ...init.headers, 'x-api-key': auth.apiKey },
    })
  } catch {
    throw new ImmichError('unreachable')
  }
  if (res.status === 401) throw new ImmichError('badKey', 401)
  if (res.status === 403) throw new ImmichError(missingPermission, 403)
  if (!res.ok) throw new ImmichError('serverError', res.status)
  return res
}

/** Needs no API key, so a failure here is about the network or the proxy. */
export async function getImmichVersion(url: string): Promise<string> {
  const endpoint = `${url}/api/server/version`
  let res: Response
  try {
    res = await send(endpoint)
  } catch {
    // An opaque answer means the server is there but doesn't allow this app.
    // Immich 4 also forbids opaque reads, so "unreachable" can still be CORS.
    const reachable = await send(endpoint, { mode: 'no-cors' }).then(
      () => true,
      () => false,
    )
    throw new ImmichError(reachable ? 'corsBlocked' : 'unreachable')
  }
  if (res.status >= 500) throw new ImmichError('serverError', res.status)
  const body = (await res.json().catch(() => null)) as Record<string, unknown> | null
  if (!res.ok || typeof body?.major !== 'number') throw new ImmichError('notImmich', res.status)
  return `${body.major}.${body.minor}.${body.patch}`
}

interface SearchPage {
  photos: ImmichPhoto[]
  /** What to add to the same search to get the next page */
  next: { cursor: string } | { page: number } | null
}

/** `localDateTime` is what the clock showed, written as if it were UTC. */
function clockOffset(localDateTime: string, moment: string | undefined): number | undefined {
  const minutes = (Date.parse(localDateTime) - Date.parse(moment ?? '')) / 60_000
  return Number.isInteger(minutes) && Math.abs(minutes) <= 14 * 60 ? minutes : undefined
}

/** When a picture was taken, for an entry about it. */
export const photoMoment = (photo: ImmichPhoto) => clockMoment(photo.takenAt, photo.utcOffset)

/** Needs the asset.read permission. */
async function searchPhotos(
  auth: ImmichAuth,
  query: Record<string, unknown>,
  signal?: AbortSignal,
): Promise<SearchPage> {
  const res = await sendWithKey(auth, '/search/metadata', 'noReadPermission', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    // Without a visibility, Immich 3 and later also return archived and hidden ones
    body: JSON.stringify({ type: 'IMAGE', visibility: 'timeline', withExif: true, ...query }),
    ...withTimeout(signal),
  })
  const body = (await res.json().catch(() => null)) as {
    assets?: {
      items?: {
        id: string
        originalFileName: string
        localDateTime: string
        fileCreatedAt?: string
        exifInfo?: {
          latitude?: number | null
          longitude?: number | null
          timeZone?: string | null
        }
      }[]
      nextCursor?: string | null
      nextPage?: string | null
    }
  } | null
  if (!Array.isArray(body?.assets?.items)) throw new ImmichError('notImmich', res.status)
  const { items, nextCursor, nextPage } = body.assets
  return {
    photos: items.map((a) => ({
      id: a.id,
      fileName: a.originalFileName,
      takenAt: a.localDateTime.slice(0, 19),
      utcOffset: a.exifInfo?.timeZone
        ? clockOffset(a.localDateTime, a.fileCreatedAt)
        : undefined,
      place:
        a.exifInfo?.latitude != null && a.exifInfo.longitude != null
          ? { latitude: a.exifInfo.latitude, longitude: a.exifInfo.longitude }
          : null,
    })),
    // Immich 4 pages by cursor, older versions by number
    next: nextCursor ? { cursor: nextCursor } : nextPage ? { page: Number(nextPage) } : null,
  }
}

/** The most recently taken pictures. */
export async function getNewestPhotos(auth: ImmichAuth, count: number): Promise<ImmichPhoto[]> {
  return (await searchPhotos(auth, { order: 'desc', size: count })).photos
}

const HOUR = 60 * 60 * 1000

/**
 * The pictures of a day (YYYY-MM-DD) in the order they were taken. The day is
 * that of the place where they were taken, so pictures of a journey land on
 * the day they belong to whatever time zone this device is in.
 */
export async function getPhotosOfDay(
  auth: ImmichAuth,
  day: string,
  signal?: AbortSignal,
): Promise<ImmichPhoto[]> {
  // Immich searches by moment, so ask for the day in every time zone (UTC-12
  // to UTC+14) and keep what the clock there says was this day
  const start = Date.parse(`${day}T00:00:00Z`)
  const query = {
    takenAfter: new Date(start - 14 * HOUR).toISOString(),
    takenBefore: new Date(start + 36 * HOUR).toISOString(),
    order: 'asc',
    size: 1000,
  }
  const photos: ImmichPhoto[] = []
  let next: SearchPage['next'] | Record<string, never> = {}
  while (next) {
    const page: SearchPage = await searchPhotos(auth, { ...query, ...next }, signal)
    photos.push(...page.photos)
    next = page.next
  }
  return photos
    .filter((photo) => photo.takenAt.startsWith(day))
    .sort((a, b) => a.takenAt.localeCompare(b.takenAt))
}

/**
 * Needs the asset.view permission. Loaded with fetch, not an <img> address:
 * an image element can't send the key, and Immich 4 refuses to be embedded.
 */
export async function getPhotoImage(
  auth: ImmichAuth,
  id: string,
  size: 'thumbnail' | 'preview',
  signal?: AbortSignal,
): Promise<Blob> {
  const path = `/assets/${encodeURIComponent(id)}/thumbnail?size=${size}`
  return (await sendWithKey(auth, path, 'noViewPermission', withTimeout(signal))).blob()
}

/**
 * A picture to keep in the diary. Immich's preview is a JPEG or WebP also for
 * formats browsers can't read, such as HEIC, and about as large as the pictures
 * the diary stores (1440 against 1600 pixels), so the original isn't needed.
 */
export async function getPhotoFile(
  auth: ImmichAuth,
  photo: ImmichPhoto,
  signal?: AbortSignal,
): Promise<File> {
  const image = await getPhotoImage(auth, photo.id, 'preview', signal)
  const type = image.type.startsWith('image/') ? image.type : 'image/jpeg'
  return new File([image], diaryFileName(photo), { type })
}

/** Where a picture is shown in Immich's own web app. */
export function immichPageUrl(auth: ImmichAuth, id: string): string {
  return `${auth.url}/photos/${encodeURIComponent(id)}`
}

/** The name a picture gets in the diary, which stores every picture as JPEG. */
export function diaryFileName(photo: ImmichPhoto): string {
  return `${photo.fileName.replace(/\.[^.]*$/, '')}.jpg`
}

/** Goes through everything that picking photos needs, and says what is missing. */
export async function testImmich(
  auth: ImmichAuth,
  count = 4,
): Promise<{ version: string; thumbnails: { photo: ImmichPhoto; image: Blob }[] }> {
  const version = await getImmichVersion(auth.url)
  let photos: ImmichPhoto[]
  try {
    photos = await getNewestPhotos(auth, count)
  } catch (e) {
    // The server just answered without a key, so what fails is the browser's
    // question whether it may send one.
    if (e instanceof ImmichError && e.problem === 'unreachable') {
      throw new ImmichError('keyHeaderBlocked')
    }
    throw e
  }
  const thumbnails = await Promise.all(
    photos.map(async (photo) => ({ photo, image: await getPhotoImage(auth, photo.id, 'thumbnail') })),
  )
  return { version, thumbnails }
}
