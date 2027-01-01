import { LOCK_SEASONS, type LockSeason } from './types'

// Where sun and moon stand, for the lock screen. Good to about half a degree, and it asks nobody
// for a location: it uses a saved place if there is one here. Otherwise the longitude comes from the
// time zone, and the latitude is that of central Europe.

const RAD = Math.PI / 180
const sin = (deg: number) => Math.sin(deg * RAD)
const cos = (deg: number) => Math.cos(deg * RAD)
const wrap = (v: number, size: number) => ((v % size) + size) % size
const TILT = 23.44

export function smoothstep(from: number, to: number, x: number): number {
  const k = Math.min(1, Math.max(0, (x - from) / (to - from)))
  return k * k * (3 - 2 * k)
}

export interface Place {
  latitude: number
  longitude: number
}

export interface SkyBody {
  /** Degrees above the horizon */
  altitude: number
  /** -1 (left edge) to 1 (right edge) */
  x: number
  /** 0 (bottom) to 1 (top); below about 0.36 it has set */
  y: number
}

export interface Sky {
  sun: SkyBody
  moon: SkyBody
  /** 0 new moon, 0.25 first quarter, 0.5 full, 0.75 last quarter */
  phase: number
  /** 0 by day, 1 at night, in between at dusk and dawn */
  night: number
  /** How much of sunrise or sunset there is, 0 to 1 */
  warmth: number
}

function orbits(ms: number) {
  const century = (ms / 86400000 + 2440587.5 - 2451545) / 36525
  const sunAnomaly = 357.5291 + 35999.0503 * century
  const moonAnomaly = 134.9634 + 477198.8676 * century
  const d = 297.8502 + 445267.1115 * century
  // Meeus, Astronomical Algorithms, 48.4
  const elongation =
    d +
    6.289 * sin(moonAnomaly) -
    2.1 * sin(sunAnomaly) +
    1.274 * sin(2 * d - moonAnomaly) +
    0.658 * sin(2 * d) +
    0.214 * sin(2 * moonAnomaly) +
    0.11 * sin(d)
  const meanLongitude = 280.466 + 36000.7698 * century
  const sunLongitude = wrap(
    meanLongitude + 1.915 * sin(sunAnomaly) + 0.02 * sin(2 * sunAnomaly),
    360,
  )
  return { sunLongitude, meanLongitude, phase: wrap(elongation / 360, 1) }
}

/** The astronomical season in the northern hemisphere. */
export function seasonAt(ms: number): LockSeason {
  return LOCK_SEASONS[Math.floor(orbits(ms).sunLongitude / 90) % 4]
}

/** Hours east of Greenwich without daylight saving, which the sun doesn't know about. */
function standardOffset(ms: number): number {
  const year = new Date(ms).getFullYear()
  const offsets = [0, 6].map((month) => new Date(year, month, 1).getTimezoneOffset())
  return -Math.max(...offsets) / 60
}

/** The place, unless it lies in another time zone: then we are travelling and it says nothing. */
export function placeInTimeZone(place: Place | undefined, ms: number): Place | undefined {
  return place && Math.abs(place.longitude / 15 - standardOffset(ms)) < 2 ? place : undefined
}

/** How far the sun is ahead of the clock, in degrees (the equation of time). */
function sunAhead(ms: number): number {
  const { sunLongitude, meanLongitude } = orbits(ms)
  return wrap(meanLongitude - 0.0057 - ecliptic(sunLongitude).ascension + 180, 360) - 180
}

function ecliptic(longitude: number) {
  return {
    ascension: Math.atan2(cos(TILT) * sin(longitude), cos(longitude)) / RAD,
    declination: Math.asin(sin(TILT) * sin(longitude)) / RAD,
  }
}

/** Sunrise and sunset on the day of `ms`, or null where the sun stays up or down all day. */
export function sunTimes(ms: number, place: Place): { rise: number; set: number } | null {
  const noon = new Date(ms).setHours(12, 0, 0, 0)
  const event = (direction: -1 | 1): number | null => {
    let time = noon
    // The sun moves on a little during the day, so refine the first guess
    for (let i = 0; i < 3; i++) {
      const { declination } = ecliptic(orbits(time).sunLongitude)
      const setting =
        (sin(-0.833) - sin(place.latitude) * sin(declination)) /
        (cos(place.latitude) * cos(declination))
      if (Math.abs(setting) > 1) return null
      const target = (direction * Math.acos(setting)) / RAD
      const angle = wrap((time / 86400000) * 360 + place.longitude + sunAhead(time), 360) - 180
      time += (wrap(target - angle + 180, 360) - 180) * 240000
    }
    return time
  }
  const rise = event(-1)
  const set = event(1)
  return rise === null || set === null ? null : { rise, set }
}

export type MoonPhase =
  | 'new'
  | 'waxingCrescent'
  | 'firstQuarter'
  | 'waxingGibbous'
  | 'full'
  | 'waningGibbous'
  | 'lastQuarter'
  | 'waningCrescent'

/** The name of the phase, and how much of the moon is lit (0 to 1). */
export function moonAt(ms: number): { name: MoonPhase; lit: number } {
  const { phase } = orbits(ms)
  const main: MoonPhase[] = ['new', 'firstQuarter', 'full', 'lastQuarter']
  const between: MoonPhase[] = [
    'waxingCrescent',
    'waxingGibbous',
    'waningGibbous',
    'waningCrescent',
  ]
  const nearest = Math.round(phase * 4)
  // The four main phases are moments; give each the day around it
  const name =
    Math.abs(phase * 4 - nearest) < 0.07 ? main[nearest % 4] : between[Math.floor(phase * 4)]
  return { name, lit: (1 - cos(phase * 360)) / 2 }
}

export function skyAt(ms: number, season: LockSeason, at?: Place): Sky {
  const { latitude, longitude: east } = at ?? { latitude: 50, longitude: standardOffset(ms) * 15 }
  const { sunLongitude, phase } = orbits(ms)
  // With another season on show, use its middle, so that the length of the day fits it
  const index = LOCK_SEASONS.indexOf(season)
  const longitude = Math.floor(sunLongitude / 90) === index ? sunLongitude : index * 90 + 45

  const body = (hourAngle: number, declination: number): SkyBody => {
    const angle = wrap(hourAngle + 180, 360) - 180
    const altitude =
      Math.asin(sin(latitude) * sin(declination) + cos(latitude) * cos(declination) * cos(angle)) /
      RAD
    const setting =
      (sin(-0.8) - sin(latitude) * sin(declination)) / (cos(latitude) * cos(declination))
    const half = Math.acos(Math.min(1, Math.max(-1, setting))) / RAD
    // The arch is as tall in winter as in summer, so that nothing bright passes behind the name
    const height = (altitude + 0.8) / (90 - Math.abs(latitude - declination) + 0.8)
    return {
      altitude,
      x: 0.82 * (Math.abs(angle) < half ? sin((90 * angle) / half) : Math.sign(angle)),
      y: 0.36 + 0.53 * Math.sign(height) * Math.pow(Math.abs(height), 0.6),
    }
  }

  const sunPlace = ecliptic(longitude)
  const moonPlace = ecliptic(longitude + phase * 360)
  const solarAngle = wrap((ms / 86400000) * 360 + east + sunAhead(ms), 360) - 180
  const sun = body(solarAngle, sunPlace.declination)
  return {
    sun,
    moon: body(solarAngle - (moonPlace.ascension - sunPlace.ascension), moonPlace.declination),
    phase,
    night: smoothstep(3, -7, sun.altitude),
    warmth: Math.exp(-(((sun.altitude + 1) / 6) ** 2)),
  }
}
