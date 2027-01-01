export const MINUTES_PER_DAY = 24 * 60

/** Whether times in this locale (see `timeLocale`) are written with AM and PM. */
export function usesHour12(locale: string): boolean {
  return !!new Intl.DateTimeFormat(locale, { hour: 'numeric' }).resolvedOptions().hour12
}

/** An hour from 0 to 23 as shown on the clock. */
export function hourLabel(hour: number, hour12: boolean): string {
  return hour12 ? String(hour % 12 || 12) : String(hour).padStart(2, '0')
}

export const minuteLabel = (minute: number): string => String(minute).padStart(2, '0')

/** Moves a time in minutes since midnight, staying on the same day. */
export const addMinutes = (time: number, minutes: number): number =>
  (time + minutes + MINUTES_PER_DAY) % MINUTES_PER_DAY
