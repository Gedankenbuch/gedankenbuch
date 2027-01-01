import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const FOLDER = 'src/changelog'

/**
 * The newest changes, for version.json: an app that isn't up to date reads
 * there what the next version brings. The dates are limited to keep it small.
 */
export function newestChanges(dates = 30): { date: string; changes: object[] }[] {
  const parts = readdirSync(FOLDER)
    .filter((name) => name.endsWith('.json'))
    .map((name) => JSON.parse(readFileSync(join(FOLDER, name), 'utf8')))
  const newest = [...new Set(parts.map((part) => part.date))].sort().slice(-dates)
  return parts.filter((part) => newest.includes(part.date))
}
