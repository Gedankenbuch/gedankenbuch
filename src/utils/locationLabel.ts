import type { EntryLocation } from '@/types'

/**
 * Short text for an entry's location: its name, unless that is only a house
 * number or a single letter, otherwise the address.
 */
export function locationLabel(location: EntryLocation | undefined): string {
  if (!location) return ''
  const { name, address } = location
  return name && name.length > 1 && !/^\d+$/.test(name) ? name : address
}
