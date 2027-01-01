/** Used when the file with the addresses can't be read */
const NOMINATIM = 'https://nominatim.openstreetmap.org'

/** OpenStreetMap allows one request per second */
const PAUSE = 1000

/** So that one lookup without an answer doesn't hold up the next */
const TIMEOUT = 10_000

export interface PlaceName {
  address: string
  name?: string
}

export interface FoundPlace {
  place_id: number
  display_name: string
  lat: string
  lon: string
  name?: string
}

/**
 * Where to look up places. OpenStreetMap asks that apps can switch its service
 * off without an update, so `public/services.json` is read anew for every
 * lookup: `"placeNames": ""` turns lookups off, for copies that are already
 * installed too.
 */
async function serviceAddress(): Promise<string> {
  let address: unknown
  try {
    const response = await fetch('/services.json', {
      cache: 'no-store',
      signal: AbortSignal.timeout(TIMEOUT),
    })
    address = (await response.json()).placeNames
  } catch {
    return NOMINATIM
  }
  return typeof address === 'string' ? address : NOMINATIM
}

const answers = new Map<string, unknown>()
let last: Promise<unknown> = Promise.resolve()
let lastStart = -PAUSE

/** One lookup after the other, a second apart. The same one isn't sent twice. */
function lookUp<T>(path: string): Promise<T> {
  const run = async (): Promise<T> => {
    if (answers.has(path)) return answers.get(path) as T
    const address = await serviceAddress()
    if (!address) throw new Error('Looking up places is switched off')
    const wait = lastStart + PAUSE - performance.now()
    if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait))
    lastStart = performance.now()
    const response = await fetch(address + path, { signal: AbortSignal.timeout(TIMEOUT) })
    if (!response.ok) throw new Error(`Looking up a place failed: ${response.status}`)
    const answer = (await response.json()) as T
    answers.set(path, answer)
    return answer
  }
  const result = last.then(run)
  last = result.catch(() => {})
  return result
}

/** Sends the coordinates to OpenStreetMap: call it only for a place the user chose to use. */
export async function reverseGeocode(latitude: number, longitude: number): Promise<PlaceName> {
  const data = await lookUp<{ display_name?: string; name?: string }>(
    `/reverse?format=jsonv2&lat=${latitude}&lon=${longitude}`,
  )
  return { address: data.display_name || `${latitude}, ${longitude}`, name: data.name }
}

export const searchPlaces = (query: string): Promise<FoundPlace[]> =>
  lookUp(`/search?format=json&q=${encodeURIComponent(query.trim())}`)
