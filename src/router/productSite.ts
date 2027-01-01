import { SITE } from '@/data/site'

/**
 * Leads to the product page, but only from the official address and while there
 * is a connection. Copies that people host themselves, previews and the dev
 * server never send anyone away: they get false and go on.
 */
export function leaveFor(url: string): boolean {
  if (location.origin !== SITE || !navigator.onLine) return false
  location.replace(url)
  return true
}
